import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  Cloud,
  FileText,
  HardDrive,
  Pencil,
  Play,
  Plus,
  Radio,
  ScrollText,
  Search,
  Share2,
  ShieldAlert,
  Skull,
  Square,
  Swords,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { CompactNumInput } from './FormFields';
import {
  CHAR_ATTR_KEYS,
  CharAttrKey,
  CharEquipmentItem,
  CharJournalEntry,
  CharLoanEntry,
  CharPowerEntry,
  CorpsCharacter,
} from '../engine/characterMath';
import type { SpaceTimeCharacter, STWalletTx } from '../engine/spacetimeMath';
import {
  SkillCatalogEntry,
  SkillSubCatalogEntry,
  CustomSkillTree,
} from '../data/corpsSkills';
import {
  CharShareCollection,
  FriendRequestRecord,
  LivePresenceEntry,
  NpcEncounterGroup,
  PartyActionRequest,
  PartyActivityLog,
  PartyActivityLogKind,
  PartyCollection,
  PartyCombatTrackerState,
  PartyHandoutRecord,
  SavedBuild,
  SavedCharacterRecord,
  SavedSubscription,
  SharedCharacterSnapshot,
  StoredCulturalLimitPack,
  StoredDutyPackage,
  UserProfileRecord,
  deletePartyActivityLog,
  makeSafeId,
  updatePartyActivityLog,
  updatePartyMeta,
} from '../lib/storage';
import type { CulturalLimitPack, DutyPackage } from '../data/campaignRules';
import { PartyAndSharesPanel } from './PartyAndSharesPanel';
import { NpcEncounterPanel } from './NpcEncounterPanel';
import { PartyCombatTrackerPanel } from './PartyCombatTrackerPanel';
import { CampaignRulesManager } from './CampaignRulesManager';
import { PartyDowntimePanel } from './PartyDowntimePanel';
import { PartyHandoutsBoard } from './PartyHandoutsBoard';
import { DiceRollPresetRequest, DiceRollRecord, DiceRollerModal } from './DiceRollerModal';

export type CampaignSubTab = 'party' | 'combat' | 'npcs' | 'handouts' | 'skill_trees' | 'rules' | 'activity_log';

const CAMPAIGN_SUBTAB_KEY = 'corps_campaign_subtab_v1';

function loadSavedCampaignSubTab(): CampaignSubTab {
  try {
    const raw = localStorage.getItem(CAMPAIGN_SUBTAB_KEY);
    if (
      raw === 'party' ||
      raw === 'combat' ||
      raw === 'npcs' ||
      raw === 'handouts' ||
      raw === 'skill_trees' ||
      raw === 'rules' ||
      raw === 'activity_log'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'party';
}

interface CampaignGmViewProps {
  user: User | null;
  myProfile?: UserProfileRecord | null;
  activeCharacter: CorpsCharacter;
  activeCharRecordId: string | null;
  activeSpaceTimeCharacter?: SpaceTimeCharacter;
  activeSpaceTimeRecordId?: string | null;
  savedCharacters: SavedCharacterRecord[];
  allBuilds: SavedBuild[];
  subscriptions: SavedSubscription[];
  myParties: PartyCollection[];
  myCharShares: CharShareCollection[];
  activePartyCode: string | null;
  activePartyMeta: PartyCollection | null;
  partyMembers?: SharedCharacterSnapshot[];
  partyCombatState?: PartyCombatTrackerState | null;
  onAdvanceCombatClockSeconds?: (seconds: number, summary?: string) => void;
  partyHandouts?: PartyHandoutRecord[];
  onApplyDowntimeToOwnCharacters?: (addHours: number, label: string, note: string) => Promise<number>;
  friendRequests?: FriendRequestRecord[];
  partyActivityLogs?: PartyActivityLog[];
  compactSidebar?: boolean;
  activeCharShareCode: string | null;
  npcEncounters: NpcEncounterGroup[];
  localSkillTrees: CustomSkillTree[];
  cloudSkillTrees: CustomSkillTree[];
  partySkillTrees: CustomSkillTree[];
  onSelectPartyCode: (code: string | null) => void;
  onSelectCharShareCode: (code: string | null) => void;
  onOpenArmoryShare: (code: string) => void;
  onSaveSubscription: (opts: {
    kind: 'armory' | 'character_share' | 'party';
    code: string;
    title: string;
    ownerName?: string;
  }) => Promise<void>;
  onRemoveSubscription: (subId: string) => Promise<void>;
  onPartyCreated: (party: PartyCollection) => void;
  onPartyUpdated?: (party: PartyCollection) => void;
  onPartyDeleted: (partyCode: string) => void;
  onToggleCampaignActive: (nextActive: boolean) => Promise<void>;
  onClaimItemToActiveCharacter: (item: CharEquipmentItem) => void;
  onAddPowerToActiveCharacter?: (entry: CharPowerEntry) => void;
  onAddBuildToSpaceTime?: (build: SavedBuild) => void;
  onSaveSharedBuildCopy?: (build: SavedBuild) => Promise<void>;
  onShareFolderToParty?: (partyCode: string, folder: string, builds: SavedBuild[]) => Promise<void>;
  onDepositItemFromActiveCharacter: (itemId: string, qtyToRemove: number) => void;
  onDepositItemFromActiveSpaceTime?: (
    subtype: 'ranged_weapon' | 'hth_weapon' | 'armor' | 'gear',
    itemId: string
  ) => void;
  onApplyJournalEntry: (entry: CharJournalEntry) => void;
  onAddLoanToActiveCharacter?: (loan: CharLoanEntry) => void;
  onApplySpaceTimeWalletTx?: (tx: STWalletTx) => void;
  onCopyBorrowedItemsPermanently?: (items: CharEquipmentItem[]) => Promise<void>;
  onOpenDmWithUser?: (uid: string, displayName: string) => void;
  onOpenPartyChat?: () => void;
  onUndoActionRequest?: (req: PartyActionRequest) => Promise<void>;
  onOpenOwnCharacter?: (charId: string, fallbackChar?: CorpsCharacter) => void;
  onOpenShareCharacterModal: () => void;
  onOpenInLiveTab?: (
    sourceType: 'char_share' | 'party',
    code: string,
    snap: SharedCharacterSnapshot,
    presence: LivePresenceEntry[]
  ) => void;
  onViewingSnapshotChange?: (
    target: { charId: string; ownerId: string; sourceType: 'party' | 'char_share' } | null
  ) => void;
  onSaveNpcEncounter: (group: NpcEncounterGroup, mode: 'local' | 'cloud') => Promise<void>;
  onDeleteNpcEncounter: (group: NpcEncounterGroup) => Promise<void>;
  onSendTokenToHexMap?: (token: {
    label: string;
    shortTag: string;
    color: string;
    size?: number;
    moveM?: number;
    note?: string;
    kind: 'character' | 'npc' | 'item';
  }) => void;
  onSaveSkillTreeLocal: (tree: CustomSkillTree) => void;
  onSaveSkillTreeCloud: (tree: CustomSkillTree) => Promise<void>;
  onPublishSkillTreeToParty: (tree: CustomSkillTree) => Promise<void>;
  onDeleteSkillTree: (tree: CustomSkillTree, scope: 'local' | 'cloud' | 'party') => Promise<void>;
  // Cultural Skill Limits & Duty Packages
  localCulturalLimits?: StoredCulturalLimitPack[];
  cloudCulturalLimits?: StoredCulturalLimitPack[];
  partyCulturalLimits?: StoredCulturalLimitPack[];
  onSaveLocalCulturalLimit?: (pack: CulturalLimitPack) => void;
  onDeleteLocalCulturalLimit?: (packId: string) => void;
  onSaveCloudCulturalLimit?: (pack: CulturalLimitPack) => Promise<void>;
  onDeleteCloudCulturalLimit?: (packId: string) => Promise<void>;
  onApplyCulturalLimitToParty?: (pack: CulturalLimitPack) => Promise<void>;
  onRemoveCulturalLimitFromParty?: (packId: string) => Promise<void>;
  localDutyPackages?: StoredDutyPackage[];
  cloudDutyPackages?: StoredDutyPackage[];
  partyDutyPackages?: StoredDutyPackage[];
  onSaveLocalDutyPackage?: (pkg: DutyPackage) => void;
  onDeleteLocalDutyPackage?: (pkgId: string) => void;
  onSaveCloudDutyPackage?: (pkg: DutyPackage) => Promise<void>;
  onDeleteCloudDutyPackage?: (pkgId: string) => Promise<void>;
  onPublishDutyPackageToParty?: (pkg: DutyPackage) => Promise<void>;
  onRemoveDutyPackageFromParty?: (pkgId: string) => Promise<void>;
  onAddDutyPackageToSheet?: (pkg: DutyPackage) => void;
  onShareRollToParty?: (summaryText: string, roll: DiceRollRecord) => Promise<void>;
  onLogActivity?: (kind: PartyActivityLogKind, summary: string, detail?: string) => void;
  onSignIn: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const DEFAULT_SKILL_GROUPS = [
  'Combat',
  'Physical',
  'Mental',
  'Social',
  'Technical',
  'Vehicle',
  'Magic / Psi',
  'Custom',
];

function makeBlankTree(): CustomSkillTree {
  return {
    id: makeSafeId('stree'),
    name: 'New Custom Skill Tree',
    description: '',
    updatedAtMs: Date.now(),
    skills: [],
  };
}

export const CampaignGmView: React.FC<CampaignGmViewProps> = ({
  user,
  myProfile,
  activeCharacter,
  activeCharRecordId,
  activeSpaceTimeCharacter,
  activeSpaceTimeRecordId,
  savedCharacters,
  allBuilds,
  subscriptions,
  myParties,
  myCharShares,
  activePartyCode,
  activePartyMeta,
  partyMembers = [],
  partyCombatState = null,
  onAdvanceCombatClockSeconds,
  partyHandouts = [],
  onApplyDowntimeToOwnCharacters,
  friendRequests = [],
  partyActivityLogs = [],
  compactSidebar = false,
  activeCharShareCode,
  npcEncounters,
  localSkillTrees,
  cloudSkillTrees,
  partySkillTrees,
  onSelectPartyCode,
  onSelectCharShareCode,
  onOpenArmoryShare,
  onSaveSubscription,
  onRemoveSubscription,
  onPartyCreated,
  onPartyUpdated,
  onPartyDeleted,
  onToggleCampaignActive,
  onClaimItemToActiveCharacter,
  onAddPowerToActiveCharacter,
  onAddBuildToSpaceTime,
  onSaveSharedBuildCopy,
  onShareFolderToParty,
  onDepositItemFromActiveCharacter,
  onDepositItemFromActiveSpaceTime,
  onApplyJournalEntry,
  onAddLoanToActiveCharacter,
  onApplySpaceTimeWalletTx,
  onCopyBorrowedItemsPermanently,
  onOpenDmWithUser,
  onOpenPartyChat,
  onUndoActionRequest,
  onOpenOwnCharacter,
  onOpenShareCharacterModal,
  onOpenInLiveTab,
  onViewingSnapshotChange,
  onSaveNpcEncounter,
  onDeleteNpcEncounter,
  onSendTokenToHexMap,
  onSaveSkillTreeLocal,
  onSaveSkillTreeCloud,
  onPublishSkillTreeToParty,
  onDeleteSkillTree,
  localCulturalLimits = [],
  cloudCulturalLimits = [],
  partyCulturalLimits = [],
  onSaveLocalCulturalLimit,
  onDeleteLocalCulturalLimit,
  onSaveCloudCulturalLimit,
  onDeleteCloudCulturalLimit,
  onApplyCulturalLimitToParty,
  onRemoveCulturalLimitFromParty,
  localDutyPackages = [],
  cloudDutyPackages = [],
  partyDutyPackages = [],
  onSaveLocalDutyPackage,
  onDeleteLocalDutyPackage,
  onSaveCloudDutyPackage,
  onDeleteCloudDutyPackage,
  onPublishDutyPackageToParty,
  onRemoveDutyPackageFromParty,
  onAddDutyPackageToSheet,
  onShareRollToParty,
  onLogActivity,
  onSignIn,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<CampaignSubTab>(() => loadSavedCampaignSubTab());
  const [togglingCampaign, setTogglingCampaign] = useState(false);

  // Activity Log Search / Filter / Inline Edit & Delete state
  const [logSearch, setLogSearch] = useState('');
  const [logKindFilter, setLogKindFilter] = useState<'all' | PartyActivityLogKind>('all');
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editLogSummary, setEditLogSummary] = useState('');
  const [editLogDetail, setEditLogDetail] = useState('');
  const [confirmDelLogId, setConfirmDelLogId] = useState<string | null>(null);
  const [logBusyId, setLogBusyId] = useState<string | null>(null);

  // NPC quick-roll modal
  const [diceOpen, setDiceOpen] = useState(false);
  const [dicePreset, setDicePreset] = useState<DiceRollPresetRequest | null>(null);

  // Custom Skill Tree Builder state
  const [editingTree, setEditingTree] = useState<CustomSkillTree>(() => makeBlankTree());
  const [savingTreeBusy, setSavingTreeBusy] = useState(false);
  const [confirmDelTreeKey, setConfirmDelTreeKey] = useState<string | null>(null);

  // Add Primary Skill form
  const [newPrimaryName, setNewPrimaryName] = useState('');
  const [newPrimaryAttr, setNewPrimaryAttr] = useState<CharAttrKey>('AWR');
  const [newPrimaryGroup, setNewPrimaryGroup] = useState('Custom');
  const [newPrimaryShift, setNewPrimaryShift] = useState<number>(0);
  const [newPrimaryNotes, setNewPrimaryNotes] = useState('');

  // Quick-add Secondary / Tertiary inputs keyed by skillId
  const [newSecBySkill, setNewSecBySkill] = useState<Record<string, string>>({});
  const [newTerBySec, setNewTerBySec] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      localStorage.setItem(CAMPAIGN_SUBTAB_KEY, subTab);
    } catch {
      // ignore storage errors
    }
  }, [subTab]);

  useEffect(() => {
    if (!confirmDelTreeKey) return;
    const t = window.setTimeout(() => setConfirmDelTreeKey(null), 3500);
    return () => window.clearTimeout(t);
  }, [confirmDelTreeKey]);

  const allTreeCards = useMemo(() => {
    const rows: { scope: 'local' | 'cloud' | 'party'; tree: CustomSkillTree }[] = [];
    for (const t of partySkillTrees) rows.push({ scope: 'party', tree: t });
    for (const t of cloudSkillTrees) rows.push({ scope: 'cloud', tree: t });
    for (const t of localSkillTrees) rows.push({ scope: 'local', tree: t });
    return rows;
  }, [localSkillTrees, cloudSkillTrees, partySkillTrees]);

  const handleToggleSession = async () => {
    if (!activePartyMeta || togglingCampaign) return;
    setTogglingCampaign(true);
    try {
      await onToggleCampaignActive(!activePartyMeta.campaignActive);
    } finally {
      setTogglingCampaign(false);
    }
  };

  const addPrimaryToEditingTree = () => {
    const cleanName = newPrimaryName.trim();
    if (!cleanName) {
      onNotify('Enter a Primary skill name first.');
      return;
    }
    const entry: SkillCatalogEntry = {
      id: makeSafeId('csk'),
      name: cleanName,
      attr: newPrimaryAttr,
      group: newPrimaryGroup.trim() || 'Custom',
      costShift: Math.max(-4, Math.min(4, Math.round(newPrimaryShift) || 0)),
      genre: 'modern_2001',
      notes: newPrimaryNotes.trim() || undefined,
      secondary: [],
    };
    setEditingTree((prev) => ({
      ...prev,
      updatedAtMs: Date.now(),
      skills: [...prev.skills, entry],
    }));
    setNewPrimaryName('');
    setNewPrimaryShift(0);
    setNewPrimaryNotes('');
  };

  const removePrimaryFromTree = (skillId: string) => {
    setEditingTree((prev) => ({
      ...prev,
      updatedAtMs: Date.now(),
      skills: prev.skills.filter((s) => s.id !== skillId),
    }));
  };

  const addSecondaryToPrimary = (skillId: string) => {
    const raw = (newSecBySkill[skillId] || '').trim();
    if (!raw) return;
    const nextSec: SkillSubCatalogEntry = { name: raw, tertiary: [] };
    setEditingTree((prev) => ({
      ...prev,
      updatedAtMs: Date.now(),
      skills: prev.skills.map((s) =>
        s.id === skillId ? { ...s, secondary: [...(s.secondary || []), nextSec] } : s
      ),
    }));
    setNewSecBySkill((prev) => ({ ...prev, [skillId]: '' }));
  };

  const removeSecondaryFromPrimary = (skillId: string, secIdx: number) => {
    setEditingTree((prev) => ({
      ...prev,
      updatedAtMs: Date.now(),
      skills: prev.skills.map((s) =>
        s.id === skillId
          ? { ...s, secondary: (s.secondary || []).filter((_, i) => i !== secIdx) }
          : s
      ),
    }));
  };

  const addTertiaryToSecondary = (skillId: string, secIdx: number) => {
    const key = `${skillId}:${secIdx}`;
    const raw = (newTerBySec[key] || '').trim();
    if (!raw) return;
    setEditingTree((prev) => ({
      ...prev,
      updatedAtMs: Date.now(),
      skills: prev.skills.map((s) => {
        if (s.id !== skillId) return s;
        const secs = [...(s.secondary || [])];
        const target = secs[secIdx];
        if (!target) return s;
        secs[secIdx] = {
          ...target,
          tertiary: [...(target.tertiary || []), { name: raw }],
        };
        return { ...s, secondary: secs };
      }),
    }));
    setNewTerBySec((prev) => ({ ...prev, [key]: '' }));
  };

  const removeTertiaryFromSecondary = (skillId: string, secIdx: number, terIdx: number) => {
    setEditingTree((prev) => ({
      ...prev,
      updatedAtMs: Date.now(),
      skills: prev.skills.map((s) => {
        if (s.id !== skillId) return s;
        const secs = [...(s.secondary || [])];
        const target = secs[secIdx];
        if (!target) return s;
        secs[secIdx] = {
          ...target,
          tertiary: (target.tertiary || []).filter((_, j) => j !== terIdx),
        };
        return { ...s, secondary: secs };
      }),
    }));
  };

  const prepareTreeForSave = (): CustomSkillTree => ({
    ...editingTree,
    name: editingTree.name.trim() || 'Untitled Skill Tree',
    description: editingTree.description?.trim() || '',
    updatedAtMs: Date.now(),
  });

  const handleSaveLocal = () => {
    const clean = prepareTreeForSave();
    setEditingTree(clean);
    onSaveSkillTreeLocal(clean);
  };

  const handleSaveCloud = async () => {
    if (!user) {
      onNotify('Sign in with Google to save custom skill trees to Cloud.');
      return;
    }
    setSavingTreeBusy(true);
    try {
      const clean = prepareTreeForSave();
      setEditingTree(clean);
      await onSaveSkillTreeCloud(clean);
    } finally {
      setSavingTreeBusy(false);
    }
  };

  const handlePublishParty = async () => {
    if (!user || !activePartyCode) {
      onNotify('Join or select an active Party first to publish a Custom Skill Tree to the Party.');
      return;
    }
    setSavingTreeBusy(true);
    try {
      const clean = prepareTreeForSave();
      setEditingTree(clean);
      await onPublishSkillTreeToParty(clean);
    } finally {
      setSavingTreeBusy(false);
    }
  };

  const filteredActivityLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return partyActivityLogs.filter((entry) => {
      if (logKindFilter !== 'all' && entry.kind !== logKindFilter) return false;
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        (entry.detail || '').toLowerCase().includes(q) ||
        (entry.actorName || '').toLowerCase().includes(q) ||
        entry.kind.toLowerCase().includes(q)
      );
    });
  }, [partyActivityLogs, logKindFilter, logSearch]);

  const handleSaveLogEdit = async (entryId: string) => {
    if (!activePartyCode || !editLogSummary.trim()) return;
    setLogBusyId(entryId);
    try {
      await updatePartyActivityLog(activePartyCode, entryId, {
        summary: editLogSummary.trim(),
        detail: editLogDetail.trim(),
      });
      setEditingLogId(null);
      onNotify('Activity log entry updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update activity log.');
    } finally {
      setLogBusyId(null);
    }
  };

  const handleDeleteLogEntry = async (entryId: string) => {
    if (!activePartyCode) return;
    setLogBusyId(entryId);
    try {
      await deletePartyActivityLog(activePartyCode, entryId);
      setConfirmDelLogId(null);
      onNotify('Activity log entry deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete activity log.');
    } finally {
      setLogBusyId(null);
    }
  };

  const isCampaignLive = Boolean(activePartyMeta?.campaignActive);
  const isPartyOwner = Boolean(user?.uid && activePartyMeta?.ownerId === user.uid);
  const [renamingParty, setRenamingParty] = useState(false);
  const [renamePartyName, setRenamePartyName] = useState('');
  const [renameCampaignName, setRenameCampaignName] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  useEffect(() => {
    setRenamingParty(false);
  }, [activePartyMeta?.id]);

  const openRenameEditor = () => {
    if (!activePartyMeta || !isPartyOwner) return;
    setRenamePartyName(activePartyMeta.name || '');
    setRenameCampaignName(activePartyMeta.campaignName || '');
    setRenamingParty(true);
  };

  const handleSavePartyRename = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user || !activePartyMeta || !isPartyOwner) return;
    const cleanParty = renamePartyName.trim();
    if (!cleanParty) {
      onNotify('Party name cannot be empty.');
      return;
    }
    setSavingRename(true);
    try {
      const updated = await updatePartyMeta(user.uid, activePartyMeta, {
        name: cleanParty,
        campaignName: renameCampaignName.trim(),
      });
      onPartyUpdated?.(updated);
      setRenamingParty(false);
      onNotify(
        updated.campaignName
          ? `Updated Party "${updated.name}" · Campaign "${updated.campaignName}".`
          : `Updated Party name to "${updated.name}".`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to rename Party / Campaign.');
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <div className={compactSidebar ? 'space-y-2.5 text-xs min-w-0' : 'space-y-3 min-w-0'}>
      {/* Top Campaign / GM Bar with Sub-Tabs + Live Campaign Start/End Control */}
      <div
        className={`border border-[var(--border-strong)] bg-[var(--bg-surface)] space-y-2 ${
          compactSidebar ? 'p-2' : 'px-3 py-2'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-stretch border border-[var(--border-line)]">
            {(
              [
                ['party', compactSidebar ? 'Party' : 'Party & Live Shares', Users],
                [
                  'combat',
                  partyCombatState?.active
                    ? `Combat (S${partyCombatState.round})`
                    : 'Combat',
                  Swords,
                ],
                [
                  'npcs',
                  compactSidebar
                    ? `NPCs (${npcEncounters.length})`
                    : `NPCs & Encounters (${npcEncounters.length})`,
                  Skull,
                ],
                [
                  'handouts',
                  compactSidebar
                    ? `Notes (${partyHandouts.length})`
                    : `Handouts (${partyHandouts.length})`,
                  FileText,
                ],
                ['skill_trees', compactSidebar ? `Skills (${allTreeCards.length})` : `Custom Skill Trees (${allTreeCards.length})`, BookOpen],
                [
                  'rules',
                  compactSidebar
                    ? `Limits & Duty (${partyCulturalLimits.length + partyDutyPackages.length})`
                    : `Cultural Limits & Duty (${partyCulturalLimits.length + partyDutyPackages.length})`,
                  ShieldAlert,
                ],
                ['activity_log', `Activity Log (${partyActivityLogs.length})`, ScrollText],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
                  compactSidebar ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 min-h-[34px] text-xs'
                } font-medium border-r last:border-r-0 border-[var(--border-line)] cursor-pointer transition-colors ${
                  subTab === id
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Campaign Name, Party Identity, GM Rename & Live Session Toggle */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {activePartyMeta ? (
              <>
                <div
                  className={`inline-flex items-center gap-1.5 px-2 py-1 border text-[11px] font-mono-num ${
                    isCampaignLive
                      ? 'border-emerald-600/60 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-bold'
                      : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                  }`}
                  title={
                    isCampaignLive
                      ? 'Campaign session is live — Dice rolls & player actions are being recorded to the Campaign Activity Log.'
                      : 'Start Campaign Session to enable the floating Campaign Activity & Dice Log for all party members.'
                  }
                >
                  <Radio className={`w-3.5 h-3.5 shrink-0 ${isCampaignLive ? 'animate-pulse' : ''}`} />
                  {activePartyMeta.campaignName?.trim() && (
                    <>
                      <span className="font-sans font-semibold text-[var(--ink-main)]">
                        {activePartyMeta.campaignName}
                      </span>
                      <span className="opacity-50">/</span>
                    </>
                  )}
                  <span className="font-sans font-medium text-[var(--ink-main)]">
                    {activePartyMeta.name}
                  </span>
                  <span className="opacity-70">({activePartyMeta.id})</span>
                  <span>· {isCampaignLive ? 'LIVE SESSION' : 'Standby'}</span>
                </div>
                {isPartyOwner && (
                  <button
                    type="button"
                    onClick={() => (renamingParty ? setRenamingParty(false) : openRenameEditor())}
                    title="Rename Party Name and Campaign Name (Party creator / GM only)"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] text-[11px] font-medium border whitespace-nowrap cursor-pointer ${
                      renamingParty
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Rename</span>
                  </button>
                )}
                {user && (
                  <button
                    type="button"
                    disabled={togglingCampaign}
                    onClick={() => void handleToggleSession()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-bold border whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                      isCampaignLive
                        ? 'border-[var(--danger)] bg-[var(--danger)] text-white hover:opacity-90'
                        : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {isCampaignLive ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isCampaignLive ? 'End Session' : 'Campaign Start'}</span>
                  </button>
                )}
              </>
            ) : (
              <span className="text-[11px] text-[var(--ink-muted)]">
                Create or join a Party below to unlock Campaign Start &amp; shared Skill Trees.
              </span>
            )}
          </div>
        </div>

        {/* Inline GM Rename Form for Party Name & Campaign Name */}
        {renamingParty && activePartyMeta && isPartyOwner && (
          <form
            onSubmit={(e) => void handleSavePartyRename(e)}
            className="pt-2 border-t border-[var(--border-line)] flex flex-wrap items-end gap-2"
          >
            <label className="flex-1 min-w-[180px] space-y-0.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Party Name
              </span>
              <input
                type="text"
                value={renamePartyName}
                onChange={(e) => setRenamePartyName(e.target.value)}
                maxLength={100}
                required
                placeholder="Party Name (e.g. Strike Team Omega)"
                className="w-full px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <label className="flex-1 min-w-[180px] space-y-0.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Campaign Name (optional)
              </span>
              <input
                type="text"
                value={renameCampaignName}
                onChange={(e) => setRenameCampaignName(e.target.value)}
                maxLength={100}
                placeholder="Campaign Title (e.g. Operation Glass Horizon)"
                className="w-full px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                disabled={savingRename}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingRename ? 'Saving…' : 'Save Names'}</span>
              </button>
              <button
                type="button"
                disabled={savingRename}
                onClick={() => setRenamingParty(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] whitespace-nowrap cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* SUB-TAB 1: PARTY & LIVE SHARES */}
      {subTab === 'party' && (
        <div className="space-y-3">
          {activePartyCode && user && onApplyDowntimeToOwnCharacters && (
            <PartyDowntimePanel
              user={user}
              activePartyCode={activePartyCode}
              activePartyName={activePartyMeta?.name}
              partyMembers={partyMembers}
              onApplyDowntimeToOwnCharacters={onApplyDowntimeToOwnCharacters}
              onLogActivity={(summary, detail) => onLogActivity?.('medical', summary, detail)}
              onNotify={onNotify}
            />
          )}
          <PartyAndSharesPanel
            compactSidebar={compactSidebar}
            user={user}
            myProfile={myProfile}
            friendRequests={friendRequests}
            activeCharacter={activeCharacter}
            activeCharRecordId={activeCharRecordId}
            activeSpaceTimeCharacter={activeSpaceTimeCharacter}
            activeSpaceTimeRecordId={activeSpaceTimeRecordId}
            savedCharacters={savedCharacters}
            allBuilds={allBuilds}
            subscriptions={subscriptions}
            myParties={myParties}
            myCharShares={myCharShares}
            activePartyCode={activePartyCode}
            activeCharShareCode={activeCharShareCode}
            onSelectPartyCode={onSelectPartyCode}
            onSelectCharShareCode={onSelectCharShareCode}
            onOpenArmoryShare={onOpenArmoryShare}
            onSaveSubscription={onSaveSubscription}
            onRemoveSubscription={onRemoveSubscription}
            onPartyCreated={onPartyCreated}
            onPartyUpdated={onPartyUpdated}
            onPartyDeleted={onPartyDeleted}
            onOpenShareCharacterModal={onOpenShareCharacterModal}
            onClaimItemToActiveCharacter={(item) => {
              onClaimItemToActiveCharacter(item);
              onLogActivity?.(
                'stash',
                `${activeCharacter.name || 'Operative'} claimed "${item.name}" to sheet`
              );
            }}
            onAddPowerToActiveCharacter={(entry) => {
              onAddPowerToActiveCharacter?.(entry);
              onLogActivity?.(
                'stash',
                `${activeCharacter.name || 'Operative'} added shared power "${entry.name}"`
              );
            }}
            onAddBuildToSpaceTime={onAddBuildToSpaceTime}
            onSaveSharedBuildCopy={onSaveSharedBuildCopy}
            onShareFolderToParty={onShareFolderToParty}
            onDepositItemFromActiveCharacter={(equipId, qty) => {
              const found = activeCharacter.equipment.find((e) => e.id === equipId);
              onDepositItemFromActiveCharacter(equipId, qty);
              if (found) {
                onLogActivity?.(
                  'stash',
                  `${activeCharacter.name || 'Operative'} deposited "${found.name}" into Party Stash`
                );
              }
            }}
            onDepositItemFromActiveSpaceTime={onDepositItemFromActiveSpaceTime}
            onApplyJournalEntry={(entry) => {
              onApplyJournalEntry(entry);
              onLogActivity?.(
                'purchase',
                `${activeCharacter.name || 'Operative'} logged "${entry.title}"`,
                entry.notes || undefined
              );
            }}
            onAddLoanToActiveCharacter={(loan) => {
              onAddLoanToActiveCharacter?.(loan);
              onLogActivity?.(
                'purchase',
                `${activeCharacter.name || 'Operative'} financed ${loan.principalCr.toLocaleString()} Cr loan for "${loan.name}"`
              );
            }}
            onApplySpaceTimeWalletTx={(tx) => {
              onApplySpaceTimeWalletTx?.(tx);
              onLogActivity?.(
                'purchase',
                `${activeSpaceTimeCharacter?.name || 'Operative'} logged "${tx.note}"`
              );
            }}
            onCopyBorrowedItemsPermanently={onCopyBorrowedItemsPermanently}
            onOpenDmWithUser={onOpenDmWithUser}
            onOpenPartyChat={onOpenPartyChat}
            onUndoActionRequest={onUndoActionRequest}
            onOpenOwnCharacter={onOpenOwnCharacter}
            onOpenInLiveTab={onOpenInLiveTab}
            onViewingSnapshotChange={onViewingSnapshotChange}
            onLogActivity={onLogActivity}
            onSignIn={onSignIn}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* SUB-TAB 1.5: DEDICATED PARTY COMBAT TRACKER */}
      {subTab === 'combat' && (
        <PartyCombatTrackerPanel
          user={user}
          activePartyCode={activePartyCode}
          partyOwnerUid={activePartyMeta?.ownerId || null}
          partyMembers={partyMembers}
          partyCombatState={partyCombatState}
          encounterNpcs={npcEncounters.flatMap((g) => g.entries)}
          onAdvanceCombatClockSeconds={onAdvanceCombatClockSeconds}
          onNotify={onNotify}
          mode="party"
        />
      )}

      {/* SUB-TAB 2: COMBAT TRACKER & NPCS */}
      {subTab === 'npcs' && (
        <NpcEncounterPanel
          user={user}
          activePartyCode={activePartyCode}
          partyOwnerUid={activePartyMeta?.ownerId || null}
          partyMembers={partyMembers}
          partyCombatState={partyCombatState}
          onAdvanceCombatClockSeconds={onAdvanceCombatClockSeconds}
          encounters={npcEncounters}
          onSaveEncounter={onSaveNpcEncounter}
          onDeleteEncounter={onDeleteNpcEncounter}
          onQuickRoll={({ label, level }) => {
            setDicePreset({ mode: 'corps_test', label, level });
            setDiceOpen(true);
          }}
          onSendTokenToHexMap={onSendTokenToHexMap}
          onNotify={onNotify}
        />
      )}

      {/* SUB-TAB 2.5: SHARED HANDOUTS & NOTES BOARD */}
      {subTab === 'handouts' && (
        <PartyHandoutsBoard
          user={user}
          activePartyCode={activePartyCode}
          activePartyOwnerId={activePartyMeta?.ownerId || null}
          handouts={partyHandouts}
          onNotify={onNotify}
        />
      )}

      {/* SUB-TAB 3: CUSTOM SKILL TREE BUILDER */}
      {subTab === 'skill_trees' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          {/* Saved Trees List */}
          <div className="lg:col-span-4 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-line)]">
              <h2 className="text-sm font-bold text-[var(--ink-main)]">Saved Custom Skill Trees</h2>
              <button
                type="button"
                onClick={() => setEditingTree(makeBlankTree())}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
              >
                <Plus className="w-3 h-3" />
                New Tree
              </button>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Custom trees automatically appear in every character&apos;s Skill Catalog dropdown (both unified and per-tree filter). Publishing a tree to your active Party shares it live with all teammates!
            </p>
            {allTreeCards.length === 0 ? (
              <div className="p-4 border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] text-center text-[var(--ink-muted)]">
                No custom skill trees yet. Build one on the right and save it Locally, to Cloud, or publish to your Party.
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
                {allTreeCards.map(({ scope, tree }) => {
                  const key = `${scope}:${tree.id}`;
                  const confirming = confirmDelTreeKey === key;
                  const activeEdit = editingTree.id === tree.id;
                  return (
                    <div
                      key={key}
                      className={`border p-2.5 space-y-1.5 ${
                        activeEdit
                          ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--ink-main)] truncate">{tree.name}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                            <span
                              className={`px-1 py-0 border uppercase font-semibold ${
                                scope === 'party'
                                  ? 'border-emerald-600/50 text-emerald-700 dark:text-emerald-300 bg-emerald-600/10'
                                  : scope === 'cloud'
                                    ? 'border-[var(--accent-sec)] text-[var(--accent-sec)] bg-[var(--accent-sec-soft)]'
                                    : 'border-[var(--border-line)] bg-[var(--bg-well)]'
                              }`}
                            >
                              {scope}
                            </span>
                            <span>{tree.skills.length} Primary skills</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingTree({
                                ...tree,
                                skills: tree.skills.map((s) => ({
                                  ...s,
                                  secondary: (s.secondary || []).map((sec) => ({
                                    ...sec,
                                    tertiary: [...(sec.tertiary || [])],
                                  })),
                                })),
                              })
                            }
                            className="px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!confirming) {
                                setConfirmDelTreeKey(key);
                                return;
                              }
                              setConfirmDelTreeKey(null);
                              void onDeleteSkillTree(tree, scope);
                            }}
                            className={`px-1.5 py-1 text-[11px] border cursor-pointer ${
                              confirming
                                ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-semibold'
                                : 'border-[var(--border-line)] text-[var(--danger)] hover:border-[var(--danger)]'
                            }`}
                          >
                            {confirming ? 'Sure?' : <Trash2 className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                      {tree.description && (
                        <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2">{tree.description}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Skill Tree Editor */}
          <div className="lg:col-span-8 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
              <h2 className="text-sm font-bold text-[var(--ink-main)]">
                Skill Tree Editor
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveLocal}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  Save Local
                </button>
                <button
                  type="button"
                  disabled={!user || savingTreeBusy}
                  onClick={() => void handleSaveCloud()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--accent-sec)] text-white hover:opacity-90 cursor-pointer disabled:opacity-40"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  Save Cloud
                </button>
                <button
                  type="button"
                  disabled={!user || !activePartyCode || savingTreeBusy}
                  onClick={() => void handlePublishParty()}
                  title={
                    activePartyCode
                      ? `Publish directly to active Party (${activePartyCode})`
                      : 'Select or join an active Party first'
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-40"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Publish to Party
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label>
                <span className="text-[11px] font-semibold text-[var(--ink-muted)] block mb-0.5">
                  Tree Name (e.g. Cyberpunk 2099, Occult, Space Opera)
                </span>
                <input
                  type="text"
                  maxLength={80}
                  value={editingTree.name}
                  onChange={(e) => setEditingTree((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs font-semibold"
                />
              </label>
              <label>
                <span className="text-[11px] font-semibold text-[var(--ink-muted)] block mb-0.5">
                  Description / Setting Notes
                </span>
                <input
                  type="text"
                  maxLength={240}
                  placeholder="Optional setting notes..."
                  value={editingTree.description || ''}
                  onChange={(e) => setEditingTree((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
                />
              </label>
            </div>

            {/* Add Primary Skill Bar */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                Add Primary Skill to Tree
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                <input
                  type="text"
                  placeholder="Primary skill name (e.g. Netrunning, Biomancy)..."
                  value={newPrimaryName}
                  onChange={(e) => setNewPrimaryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addPrimaryToEditingTree();
                    }
                  }}
                  className="col-span-2 sm:col-span-5 px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)]"
                />
                <select
                  value={newPrimaryAttr}
                  onChange={(e) => setNewPrimaryAttr(e.target.value as CharAttrKey)}
                  className="sm:col-span-2 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num"
                >
                  {CHAR_ATTR_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <select
                  value={newPrimaryGroup}
                  onChange={(e) => setNewPrimaryGroup(e.target.value)}
                  className="sm:col-span-3 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)]"
                >
                  {DEFAULT_SKILL_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <CompactNumInput
                  min={-4}
                  max={4}
                  value={newPrimaryShift}
                  onChange={(n) => setNewPrimaryShift(Math.max(-4, Math.min(4, n)))}
                  title="Difficulty Cost Shift (-2..+4)"
                  placeholder="Diff"
                  className="sm:col-span-2 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Optional skill rules / description..."
                  value={newPrimaryNotes}
                  onChange={(e) => setNewPrimaryNotes(e.target.value)}
                  className="flex-1 min-w-[180px] px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)]"
                />
                <button
                  type="button"
                  onClick={addPrimaryToEditingTree}
                  className="inline-flex items-center gap-1 px-3 py-1 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Primary
                </button>
              </div>
            </div>

            {/* Tree Skills List */}
            {editingTree.skills.length === 0 ? (
              <div className="p-6 border border-dashed border-[var(--border-line)] text-center text-[var(--ink-muted)]">
                No skills in this tree yet. Add Primary skills above, then nest Secondary (2°) and Tertiary (3°) specializations beneath them.
              </div>
            ) : (
              <div className="space-y-2 max-h-[460px] overflow-y-auto overscroll-contain pr-0.5">
                {editingTree.skills.map((sk) => (
                  <div
                    key={sk.id}
                    className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-[var(--ink-main)]">{sk.name}</span>{' '}
                        <span className="font-mono-num text-[var(--accent)]">
                          ({sk.attr}
                          {sk.costShift !== 0 ? `, Diff ${sk.costShift > 0 ? `+${sk.costShift}` : sk.costShift}` : ''})
                        </span>{' '}
                        <span className="text-[var(--ink-muted)]">· {sk.group}</span>
                        {sk.notes && (
                          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{sk.notes}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removePrimaryFromTree(sk.id)}
                        className="px-1.5 py-0.5 text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer font-bold"
                        title="Remove Primary skill"
                      >
                        ×
                      </button>
                    </div>

                    {/* Secondary Skills */}
                    <div className="pl-3 border-l-2 border-[var(--accent-sec)] space-y-1.5">
                      {(sk.secondary || []).map((sec, sIdx) => {
                        const terKey = `${sk.id}:${sIdx}`;
                        return (
                          <div
                            key={sIdx}
                            className="bg-[var(--bg-canvas)] border border-[var(--border-line)] p-1.5 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--ink-main)]">↳ {sec.name}</span>
                              <button
                                type="button"
                                onClick={() => removeSecondaryFromPrimary(sk.id, sIdx)}
                                className="text-[var(--danger)] font-bold cursor-pointer px-1"
                                title="Remove Secondary skill"
                              >
                                ×
                              </button>
                            </div>
                            {/* Tertiary tags */}
                            <div className="flex flex-wrap items-center gap-1 pl-2">
                              {(sec.tertiary || []).map((ter, tIdx) => (
                                <span
                                  key={tIdx}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[10.5px]"
                                >
                                  <span>↳↳ {ter.name}</span>
                                  <button
                                    type="button"
                                    onClick={() => removeTertiaryFromSecondary(sk.id, sIdx, tIdx)}
                                    className="text-[var(--danger)] font-bold cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="text"
                                  placeholder="+ Tertiary (3°)..."
                                  value={newTerBySec[terKey] || ''}
                                  onChange={(e) =>
                                    setNewTerBySec((prev) => ({ ...prev, [terKey]: e.target.value }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      addTertiaryToSecondary(sk.id, sIdx);
                                    }
                                  }}
                                  className="w-32 px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10.5px]"
                                />
                                <button
                                  type="button"
                                  onClick={() => addTertiaryToSecondary(sk.id, sIdx)}
                                  className="px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                                >
                                  +3°
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Add Secondary (2°) skill under this Primary..."
                          value={newSecBySkill[sk.id] || ''}
                          onChange={(e) =>
                            setNewSecBySkill((prev) => ({ ...prev, [sk.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addSecondaryToPrimary(sk.id);
                            }
                          }}
                          className="flex-1 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => addSecondaryToPrimary(sk.id)}
                          className="px-2 py-1 text-[11px] font-semibold border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] cursor-pointer hover:bg-[var(--accent-sec)] hover:text-white"
                        >
                          + 2°
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: CULTURAL SKILL LIMITS & DUTY PACKAGES */}
      {subTab === 'rules' && (
        <CampaignRulesManager
          userUid={user?.uid || null}
          activePartyCode={activePartyCode}
          activePartyName={activePartyMeta?.name || null}
          isPartyOwner={Boolean(user && activePartyMeta && activePartyMeta.ownerId === user.uid)}
          activeCharacterName={activeCharacter.name || 'Active Character'}
          localCulturalLimits={localCulturalLimits}
          cloudCulturalLimits={cloudCulturalLimits}
          partyCulturalLimits={partyCulturalLimits}
          onSaveLocalCulturalLimit={(p) => onSaveLocalCulturalLimit?.(p)}
          onDeleteLocalCulturalLimit={(id) => onDeleteLocalCulturalLimit?.(id)}
          onSaveCloudCulturalLimit={onSaveCloudCulturalLimit}
          onDeleteCloudCulturalLimit={onDeleteCloudCulturalLimit}
          onApplyCulturalLimitToParty={onApplyCulturalLimitToParty}
          onRemoveCulturalLimitFromParty={onRemoveCulturalLimitFromParty}
          localDutyPackages={localDutyPackages}
          cloudDutyPackages={cloudDutyPackages}
          partyDutyPackages={partyDutyPackages}
          onSaveLocalDutyPackage={(p) => onSaveLocalDutyPackage?.(p)}
          onDeleteLocalDutyPackage={(id) => onDeleteLocalDutyPackage?.(id)}
          onSaveCloudDutyPackage={onSaveCloudDutyPackage}
          onDeleteCloudDutyPackage={onDeleteCloudDutyPackage}
          onPublishDutyPackageToParty={onPublishDutyPackageToParty}
          onRemoveDutyPackageFromParty={onRemoveDutyPackageFromParty}
          onAddDutyPackageToSheet={onAddDutyPackageToSheet}
          compact={compactSidebar}
        />
      )}

      {/* SUB-TAB 5: CAMPAIGN ACTIVITY LOG (CURRENT & PREVIOUS SESSIONS) */}
      {subTab === 'activity_log' && (
        <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
            <div className="flex items-center gap-2 min-w-0">
              <ScrollText className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-[var(--ink-main)]">
                  Party Activity &amp; Session Log
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  View, search, edit, or delete logged rolls, gear swaps, stash transfers, and session events across current and previous sessions.
                </p>
              </div>
            </div>
            {activePartyMeta && (
              <span className="font-mono-num text-[10.5px] px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)]">
                {activePartyMeta.name} · {filteredActivityLogs.length} / {partyActivityLogs.length} entries
              </span>
            )}
          </div>

          {!activePartyCode || !activePartyMeta ? (
            <div className="p-6 border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] text-center text-[var(--ink-muted)]">
              Select or join an active Party to inspect and manage its Campaign Activity Log.
            </div>
          ) : (
            <>
              {/* Dedicated Combat Tracker Log feed (kept out of Party Chat) */}
              {partyCombatState && (() => {
                const isGm = Boolean(user?.uid && activePartyMeta.ownerId === user.uid);
                const visibleCombatLogs = partyCombatState.hideEntireCombatFromPlayers && !isGm
                  ? []
                  : (partyCombatState.log || []).filter((l) => isGm || !l.gmOnly);
                if (visibleCombatLogs.length === 0) return null;
                return (
                  <div className="border border-[var(--accent)]/50 bg-[var(--bg-canvas)] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1">
                      <span className="text-xs font-bold text-[var(--accent)] inline-flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5" />
                        Combat Tracker Log ({visibleCombatLogs.length})
                      </span>
                      <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                        Sec {partyCombatState.round} · Seg {partyCombatState.currentSegment}
                      </span>
                    </div>
                    <div className="max-h-44 overflow-y-auto space-y-1 pr-1 text-[11px] font-mono-num">
                      {visibleCombatLogs.map((entry) => (
                        <div
                          key={entry.id}
                          className={`flex items-baseline gap-1.5 px-1.5 py-0.5 border-l-2 ${
                            entry.gmOnly
                              ? 'border-purple-500 bg-purple-500/5 text-purple-800 dark:text-purple-200'
                              : 'border-[var(--accent)]/60 bg-[var(--bg-well)]/60 text-[var(--ink-main)]'
                          }`}
                        >
                          <span className="text-[10px] text-[var(--ink-muted)] shrink-0">
                            [S{entry.round}·#{entry.segment}]
                          </span>
                          <strong className="shrink-0">{entry.actorName}:</strong>
                          <span className="min-w-0 break-words">{entry.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search logs by actor, item, roll, or note..."
                    className="w-full pl-7 pr-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
                  />
                </div>
                <select
                  value={logKindFilter}
                  onChange={(e) => setLogKindFilter(e.target.value as 'all' | PartyActivityLogKind)}
                  className="px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs font-mono-num"
                >
                  <option value="all">All Event Types</option>
                  <option value="dice">Dice Rolls</option>
                  <option value="equip">Equipment / Readiness</option>
                  <option value="stash">Party Stash</option>
                  <option value="purchase">Purchases / Journal</option>
                  <option value="carry">Carry / Lift</option>
                  <option value="medical">Medical / First Aid</option>
                  <option value="system">Session / System</option>
                </select>
              </div>

              {filteredActivityLogs.length === 0 ? (
                <div className="p-6 border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] text-center text-[var(--ink-muted)]">
                  No activity log entries match your filter yet. Start a Campaign Session or log dice rolls and gear actions to populate history.
                </div>
              ) : (
                <div className="space-y-2 max-h-[580px] overflow-y-auto pr-0.5">
                  {filteredActivityLogs.map((entry) => {
                    const canModify =
                      Boolean(user?.uid) &&
                      (entry.actorUid === user?.uid || activePartyMeta.ownerId === user?.uid);
                    const isEditing = editingLogId === entry.id;
                    const isConfirmDel = confirmDelLogId === entry.id;
                    const isBusy = logBusyId === entry.id;
                    const ts = entry.createdAtMs
                      ? new Date(entry.createdAtMs).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';
                    return (
                      <div
                        key={entry.id}
                        className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold uppercase border border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]">
                              {entry.kind}
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--ink-main)]">
                              {entry.actorName || 'Player'}
                            </span>
                            {ts && (
                              <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                                · {ts}
                              </span>
                            )}
                          </div>
                          {canModify && !isEditing && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setEditingLogId(entry.id);
                                  setEditLogSummary(entry.summary);
                                  setEditLogDetail(entry.detail || '');
                                  setConfirmDelLogId(null);
                                }}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
                                title="Edit log entry"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (!isConfirmDel) {
                                    setConfirmDelLogId(entry.id);
                                    return;
                                  }
                                  void handleDeleteLogEntry(entry.id);
                                }}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] border cursor-pointer disabled:opacity-40 ${
                                  isConfirmDel
                                    ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-bold'
                                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] hover:border-[var(--danger)]'
                                }`}
                                title="Delete log entry"
                              >
                                <Trash2 className="w-3 h-3" />
                                {isConfirmDel ? 'Confirm?' : 'Delete'}
                              </button>
                            </div>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="space-y-1.5 pt-1">
                            <input
                              type="text"
                              value={editLogSummary}
                              onChange={(e) => setEditLogSummary(e.target.value)}
                              maxLength={240}
                              placeholder="Event summary..."
                              className="w-full px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs font-medium"
                            />
                            <textarea
                              rows={2}
                              value={editLogDetail}
                              onChange={(e) => setEditLogDetail(e.target.value)}
                              maxLength={500}
                              placeholder="Optional detail or roll breakdown..."
                              className="w-full px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px] font-mono-num"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy || !editLogSummary.trim()}
                                onClick={() => void handleSaveLogEdit(entry.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                              >
                                <Check className="w-3 h-3" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingLogId(null)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                              >
                                <X className="w-3 h-3" /> Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="text-xs font-medium text-[var(--ink-main)] break-words">
                              {entry.summary}
                            </div>
                            {entry.detail && (
                              <div className="text-[11px] font-mono-num text-[var(--ink-muted)] whitespace-pre-wrap break-words bg-[var(--bg-well)] px-2 py-1 border border-[var(--border-line)]">
                                {entry.detail}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Dice Roller Modal for NPC / GM quick rolls */}
      <DiceRollerModal
        open={diceOpen}
        onClose={() => setDiceOpen(false)}
        character={activeCharacter}
        initialRequest={dicePreset}
        canShareToParty={Boolean(activePartyCode && onShareRollToParty)}
        onShareRollToParty={onShareRollToParty}
        onRollCompleted={(rec) => {
          onLogActivity?.('dice', `GM/NPC Roll — ${rec.label}`, rec.detail);
        }}
      />
    </div>
  );
};
