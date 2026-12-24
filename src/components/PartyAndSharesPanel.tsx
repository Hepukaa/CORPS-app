import React, { useEffect, useMemo, useState } from 'react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  Award,
  Backpack,
  Bookmark,
  BookmarkCheck,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Download,
  Eye,
  FolderOpen,
  Hand,
  HeartPulse,
  Link2,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  Search,
  Share2,
  Shield,
  Sparkles,
  Split,
  StickyNote,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CompactNumInput } from './FormFields';
import {
  CHAR_ATTR_KEYS,
  CharAttrKey,
  CharEquipmentItem,
  CharJournalEntry,
  CharPowerEntry,
  CorpsCharacter,
  calcCharacter,
  corpsRollTarget,
  savedBuildToEquipment,
} from '../engine/characterMath';
import {
  PowerBuilderInput,
  calcCorpsPower,
  normalizePowerInput,
  powerToCharEntry,
} from '../engine/powerMath';
import { CORPS_CORE_ITEMS, coreItemToEquipment } from '../data/corpsCoreItems';
import {
  CharShareCollection,
  FriendRequestRecord,
  LivePresenceEntry,
  PartyActionRequest,
  PartyActivityLogKind,
  PartyCarryRecord,
  PartyCharacterNote,
  PartyCollection,
  PartyParticipant,
  PartySharedItem,
  PartySplitPurchase,
  PartyStashItem,
  PartyVehicleRecord,
  SavedBuild,
  SavedCharacterRecord,
  SavedSubscription,
  SharedCharacterSnapshot,
  UserProfileRecord,
  addPartyStashItem,
  buildCharShareUrl,
  buildPartyUrl,
  claimPartyStashItem,
  cleanupPartyCarriesForUser,
  createParty,
  deleteParty,
  deletePartySharedFolder,
  deletePartySharedItem,
  deletePartyStashItem,
  getUserProfile,
  leavePartyParticipant,
  linkCharacterToParty,
  makeSafeId,
  normalizeCharShareCode,
  normalizePartyCode,
  partySharedItemToBuild,
  resolveMemberBlockedUids,
  resolveMemberCarryPolicy,
  resolveMemberMedicalPolicy,
  subscribeToCharShare,
  subscribeToParty,
  subscribeToPartyActionRequests,
  subscribeToPartyCarries,
  subscribeToPartyNotes,
  subscribeToPartyParticipants,
  subscribeToPartySharedItems,
  subscribeToPartySplitPurchases,
  subscribeToPartyVehicles,
  unlinkCharacterFromParty,
  updatePartyCredits,
  upsertPartyParticipant,
} from '../lib/storage';
import {
  PARTY_EXPORT_OPTS,
  PartyExportMode,
  formatPartyExport,
  splitDiscordMessages,
} from '../utils/formatters';
import {
  LiveCharacterViewerModal,
  PresenceStatusBadge,
  parseSharedCharacterPayload,
} from './LiveCharacterViewerModal';
import { CharacterPortrait } from './CharacterPortrait';
import {
  UserAvatarBadge,
  UserProfilePopoverModal,
  UserProfileTarget,
} from './UserProfilePopoverModal';
import {
  LeavePartySafeguardModal,
  OwnerCarryPolicyPanel,
  ParsedPartyMember,
  PartyCarryManagerModal,
  PartyCharacterNotesPanel,
  PartyCombinedWealthBanner,
  PartyEquipmentDirectoryTab,
  PartyMedicalAidModal,
  PartyMemberSimplifiedSheet,
  PartySplitPurchasePanel,
  computeMemberDamageSummary,
  getMemberCarryAdjustment,
  parseCarryItemsJson,
} from './PartyCollaborationPanels';
import {
  PartyVehiclesTab,
  SplitBillPrefillDraft,
  extractVehicleFromCoreItem,
  extractVehicleFromSavedBuild,
  isCoreVehicleItem,
  serializeVehicleDraftForSplit,
} from './PartyVehiclesTab';

interface PartyAndSharesPanelProps {
  compactSidebar?: boolean;
  user: User | null;
  myProfile?: UserProfileRecord | null;
  friendRequests?: FriendRequestRecord[];
  activeCharacter: CorpsCharacter;
  activeCharRecordId: string | null;
  savedCharacters: SavedCharacterRecord[];
  allBuilds: SavedBuild[];
  subscriptions: SavedSubscription[];
  myParties: PartyCollection[];
  myCharShares: CharShareCollection[];
  activePartyCode: string | null;
  activeCharShareCode: string | null;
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
  onPartyDeleted: (partyCode: string) => void;
  onClaimItemToActiveCharacter: (item: CharEquipmentItem) => void;
  onAddPowerToActiveCharacter?: (entry: CharPowerEntry) => void;
  onAddBuildToSpaceTime?: (build: SavedBuild) => void;
  onSaveSharedBuildCopy?: (build: SavedBuild) => Promise<void>;
  onShareFolderToParty?: (partyCode: string, folder: string, builds: SavedBuild[]) => Promise<void>;
  onDepositItemFromActiveCharacter: (itemId: string, qtyToRemove: number) => void;
  onApplyJournalEntry?: (entry: CharJournalEntry) => void;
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
  onLogActivity?: (kind: PartyActivityLogKind, summary: string, detail?: string) => void;
  onSignIn: () => Promise<void>;
  onNotify: (msg: string) => void;
}

interface SkillCandidateOption {
  key: string;
  label: string;
  searchValue: string;
  kind: 'attr' | 'primary' | 'secondary' | 'tertiary';
  attr: CharAttrKey;
  primaryName?: string;
  secondaryName?: string;
  tertiaryName?: string;
  memberCount: number;
  maxLevel: number;
}

/** Build the Skill Finder options dynamically from the skills party members actually possess */
function buildDynamicPartySkillCandidates(members: ParsedPartyMember[]): SkillCandidateOption[] {
  const map = new Map<string, SkillCandidateOption>();

  const record = (cand: Omit<SkillCandidateOption, 'memberCount' | 'maxLevel'>, level: number) => {
    const existing = map.get(cand.key);
    if (existing) {
      existing.memberCount += 1;
      existing.maxLevel = Math.max(existing.maxLevel, level);
    } else {
      map.set(cand.key, { ...cand, memberCount: 1, maxLevel: level });
    }
  };

  for (const { ch } of members) {
    const derived = calcCharacter(ch);
    const seenForMember = new Set<string>();

    for (const sk of derived.skillsComputed) {
      const pName = sk.name.trim();
      if (!pName) continue;
      const pKey = `pri:${pName.toLowerCase()}`;
      if (!seenForMember.has(pKey)) {
        seenForMember.add(pKey);
        record(
          {
            key: pKey,
            label: `${pName} (${sk.attr})`,
            searchValue: pName,
            kind: 'primary',
            attr: sk.attr,
            primaryName: pName,
          },
          sk.level
        );
      }

      for (const sec of sk.secondaryComputed) {
        const sName = sec.name.trim();
        if (!sName) continue;
        const sKey = `sec:${pName.toLowerCase()}:${sName.toLowerCase()}`;
        if (!seenForMember.has(sKey)) {
          seenForMember.add(sKey);
          record(
            {
              key: sKey,
              label: `${sName} — ${pName} (${sk.attr})`,
              searchValue: sName,
              kind: 'secondary',
              attr: sk.attr,
              primaryName: pName,
              secondaryName: sName,
            },
            sk.level + sec.level
          );
        }

        for (const ter of sec.tertiaryComputed) {
          const tName = ter.name.trim();
          if (!tName) continue;
          const tKey = `ter:${pName.toLowerCase()}:${sName.toLowerCase()}:${tName.toLowerCase()}`;
          if (!seenForMember.has(tKey)) {
            seenForMember.add(tKey);
            record(
              {
                key: tKey,
                label: `${tName} — ${pName} → ${sName} (${sk.attr})`,
                searchValue: tName,
                kind: 'tertiary',
                attr: sk.attr,
                primaryName: pName,
                secondaryName: sName,
                tertiaryName: tName,
              },
              sk.level + sec.level + ter.level
            );
          }
        }
      }
    }
  }

  const skillsSorted = Array.from(map.values()).sort((a, b) => {
    if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
    if (b.maxLevel !== a.maxLevel) return b.maxLevel - a.maxLevel;
    return a.label.localeCompare(b.label);
  });

  const attrs: SkillCandidateOption[] = CHAR_ATTR_KEYS.map((attr) => ({
    key: `attr:${attr}`,
    label: `${attr} (Attribute Check)`,
    searchValue: attr,
    kind: 'attr',
    attr,
    memberCount: members.length,
    maxLevel: members.reduce((mx, m) => Math.max(mx, Number(m.ch.attrs[attr]) || 0), 0),
  }));

  return [...skillsSorted, ...attrs];
}

interface PartySkillEval {
  member: SharedCharacterSnapshot;
  ch: CorpsCharacter;
  baseLevel: number;
  penalty: number;
  effectiveLevel: number;
  pathLabel: string;
  badge: 'Trained' | 'Fam' | 'Untrained Apt' | 'Attribute';
  odds: ReturnType<typeof corpsRollTarget>;
}

function evaluateCharacterForSkillQuery(
  member: SharedCharacterSnapshot,
  ch: CorpsCharacter,
  queryText: string,
  difficulty: number,
  factorPenalties: boolean,
  dynamicCandidates: SkillCandidateOption[]
): PartySkillEval {
  const derived = calcCharacter(ch);
  const q = queryText.trim().toLowerCase();
  const penalty = factorPenalties
    ? derived.exertionPenalty + (ch.disableAutoDamageEffects ? 0 : ch.hitLocs.wholeBody?.imp || 0)
    : 0;

  // 1. Check direct attribute test (STR, AGL, AWR, WIL, HLT, POW)
  const attrMatch = CHAR_ATTR_KEYS.find(
    (a) => q === a.toLowerCase() || q.startsWith(`${a.toLowerCase()} (`)
  );
  if (attrMatch) {
    const baseLevel = Number(ch.attrs[attrMatch]) || 0;
    const effectiveLevel = Math.max(0, baseLevel - penalty);
    return {
      member,
      ch,
      baseLevel,
      penalty,
      effectiveLevel,
      pathLabel: `${attrMatch} Attribute ${baseLevel}`,
      badge: 'Attribute',
      odds: corpsRollTarget(effectiveLevel, difficulty),
    };
  }

  // Determine governing attribute dynamically from the party's active skills
  const catalogMatch = dynamicCandidates.find(
    (c) =>
      c.kind !== 'attr' &&
      (c.label.toLowerCase() === q ||
        c.primaryName?.toLowerCase() === q ||
        c.secondaryName?.toLowerCase() === q ||
        c.tertiaryName?.toLowerCase() === q)
  );

  let bestLevel = -1;
  let bestPath = '';
  let bestBadge: 'Trained' | 'Fam' | 'Untrained Apt' | 'Attribute' = 'Untrained Apt';

  const consider = (lvl: number, path: string, badge: 'Trained' | 'Fam' | 'Untrained Apt') => {
    if (lvl > bestLevel) {
      bestLevel = lvl;
      bestPath = path;
      bestBadge = badge;
    }
  };

  for (const sk of derived.skillsComputed) {
    const priLower = sk.name.trim().toLowerCase();
    const priMatches =
      (q && priLower.includes(q)) ||
      (catalogMatch?.primaryName && priLower === catalogMatch.primaryName.toLowerCase());

    if (priMatches) {
      consider(
        sk.level,
        `${sk.name} ${sk.level}`,
        sk.familiarity && sk.level <= derived.attrApt[sk.attr] ? 'Fam' : 'Trained'
      );
    }

    for (const sec of sk.secondaryComputed) {
      const secLower = sec.name.trim().toLowerCase();
      const secTotal = sk.level + sec.level;
      const secMatches =
        (q && (secLower.includes(q) || `${priLower} ${secLower}`.includes(q))) ||
        (catalogMatch?.secondaryName && secLower === catalogMatch.secondaryName.toLowerCase());
      if (secMatches) {
        consider(secTotal, `${sk.name} ${sk.level} + ${sec.name} +${sec.level} = ${secTotal}`, 'Trained');
      }

      for (const ter of sec.tertiaryComputed) {
        const terLower = ter.name.trim().toLowerCase();
        const terTotal = secTotal + ter.level;
        const terMatches =
          (q && (terLower.includes(q) || `${secLower} ${terLower}`.includes(q))) ||
          (catalogMatch?.tertiaryName && terLower === catalogMatch.tertiaryName.toLowerCase());
        if (terMatches) {
          consider(
            terTotal,
            `${sk.name} ${sk.level} + ${sec.name} +${sec.level} + ${ter.name} +${ter.level} = ${terTotal}`,
            'Trained'
          );
        }
      }
    }
  }

  // Fallback to governing attribute Aptitude if untrained
  if (bestLevel < 0) {
    const govAttr: CharAttrKey = catalogMatch?.attr || 'AWR';
    const apt = derived.attrApt[govAttr];
    bestLevel = apt;
    bestPath = `${govAttr} Aptitude (${apt})`;
    bestBadge = 'Untrained Apt';
  }

  const effectiveLevel = Math.max(0, bestLevel - penalty);
  return {
    member,
    ch,
    baseLevel: bestLevel,
    penalty,
    effectiveLevel,
    pathLabel: bestPath,
    badge: bestBadge,
    odds: corpsRollTarget(effectiveLevel, difficulty),
  };
}

export const PartyAndSharesPanel: React.FC<PartyAndSharesPanelProps> = ({
  user,
  myProfile,
  friendRequests = [],
  activeCharacter,
  activeCharRecordId,
  savedCharacters,
  allBuilds,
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
  onClaimItemToActiveCharacter,
  onAddPowerToActiveCharacter,
  onAddBuildToSpaceTime,
  onSaveSharedBuildCopy,
  onShareFolderToParty,
  onDepositItemFromActiveCharacter,
  onApplyJournalEntry,
  onCopyBorrowedItemsPermanently,
  onOpenDmWithUser,
  onOpenPartyChat,
  onUndoActionRequest,
  onOpenOwnCharacter,
  onOpenShareCharacterModal,
  onOpenInLiveTab,
  onViewingSnapshotChange,
  onLogActivity,
  onSignIn,
  onNotify,
  compactSidebar = false,
}) => {
  const [profileTarget, setProfileTarget] = useState<UserProfileTarget | null>(null);
  const displayName =
    myProfile?.displayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    'Player';
  const myAvatarData = myProfile?.avatarData || user?.photoURL || '';
  const cloudChars = useMemo(
    () => savedCharacters.filter((c) => c.storage === 'cloud'),
    [savedCharacters]
  );

  // Join / Create controls
  const [joinInput, setJoinInput] = useState('');
  const [joinPartyBusy, setJoinPartyBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyDesc, setNewPartyDesc] = useState('');
  const [newPartyCredits, setNewPartyCredits] = useState('0');
  const [creatingParty, setCreatingParty] = useState(false);

  // Live Party subscription state
  const [partyMeta, setPartyMeta] = useState<PartyCollection | null>(null);
  const [partyParticipants, setPartyParticipants] = useState<PartyParticipant[]>([]);
  const [partyMembers, setPartyMembers] = useState<SharedCharacterSnapshot[]>([]);
  const [partyStash, setPartyStash] = useState<PartyStashItem[]>([]);
  const [partySharedItems, setPartySharedItems] = useState<PartySharedItem[]>([]);
  const [partyPresence, setPartyPresence] = useState<LivePresenceEntry[]>([]);
  const [partyCarries, setPartyCarries] = useState<PartyCarryRecord[]>([]);
  const [partySplitPurchases, setPartySplitPurchases] = useState<PartySplitPurchase[]>([]);
  const [partyVehicles, setPartyVehicles] = useState<PartyVehicleRecord[]>([]);
  const [partyNotes, setPartyNotes] = useState<PartyCharacterNote[]>([]);
  const [partyActionRequests, setPartyActionRequests] = useState<PartyActionRequest[]>([]);
  const [partyError, setPartyError] = useState<string | null>(null);
  const [partyTab, setPartyTab] = useState<
    'roster' | 'equipment' | 'vehicles' | 'finder' | 'folders' | 'stash' | 'split'
  >('roster');
  const [splitBillPrefill, setSplitBillPrefill] = useState<SplitBillPrefillDraft | null>(null);
  const [folderFilterKind, setFolderFilterKind] = useState<'all' | 'power' | 'item'>('all');
  const [folderSearch, setFolderSearch] = useState('');
  const [selectedShareFolder, setSelectedShareFolder] = useState<string>('');
  const [sharingFolderBusy, setSharingFolderBusy] = useState(false);
  const [userProfilesByUid, setUserProfilesByUid] = useState<Record<string, UserProfileRecord | null>>({});
  const [brokenAvatarUids, setBrokenAvatarUids] = useState<Record<string, boolean>>({});
  const equipBuilds = useMemo(
    () => allBuilds.filter((b) => b.category !== 'power'),
    [allBuilds]
  );
  const myFoldersWithCounts = useMemo(() => {
    const map = new Map<string, { folder: string; powers: number; items: number; builds: SavedBuild[] }>();
    for (const b of allBuilds) {
      const f = (b.folder || 'General').trim() || 'General';
      const entry = map.get(f) || { folder: f, powers: 0, items: 0, builds: [] };
      if (b.category === 'power') entry.powers += 1;
      else entry.items += 1;
      entry.builds.push(b);
      map.set(f, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.folder.localeCompare(b.folder));
  }, [allBuilds]);

  // Expanded simplified sheet previews, notes, & permissions toggles on roster cards
  const [expandedSheetIds, setExpandedSheetIds] = useState<Record<string, boolean>>({});
  const [expandedPolicyIds, setExpandedPolicyIds] = useState<Record<string, boolean>>({});
  const [expandedNotesIds, setExpandedNotesIds] = useState<Record<string, boolean>>({});
  const [carryTargetCharId, setCarryTargetCharId] = useState<string | null>(null);
  const [medicalTargetCharId, setMedicalTargetCharId] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportMode, setExportMode] = useState<PartyExportMode>('overview');
  const [leavePrompt, setLeavePrompt] = useState<{
    mode: 'leave_party' | 'unlink_char';
    charId?: string;
    charName?: string;
  } | null>(null);

  // Live Char Share subscription state
  const [charShareMeta, setCharShareMeta] = useState<CharShareCollection | null>(null);
  const [charShareItems, setCharShareItems] = useState<SharedCharacterSnapshot[]>([]);
  const [charSharePresence, setCharSharePresence] = useState<LivePresenceEntry[]>([]);
  const [charShareError, setCharShareError] = useState<string | null>(null);

  // Live Viewer Modal
  const [viewingCharId, setViewingCharId] = useState<string | null>(null);
  const [viewingSource, setViewingSource] = useState<'party' | 'share'>('party');

  // Party Link Character picker
  const [charToLinkId, setCharToLinkId] = useState<string>('');
  const [linkBusy, setLinkBusy] = useState(false);

  // Credits delta input
  const [creditsDeltaInput, setCreditsDeltaInput] = useState('');

  // Stash Add forms
  const [stashAddMode, setStashAddMode] = useState<'custom' | 'build' | 'core' | 'deposit'>('custom');
  const [customStashName, setCustomStashName] = useState('');
  const [customStashQty, setCustomStashQty] = useState('1');
  const [customStashCost, setCustomStashCost] = useState('0');
  const [customStashMass, setCustomStashMass] = useState('0');
  const [customStashNotes, setCustomStashNotes] = useState('');
  const [selectedBuildId, setSelectedBuildId] = useState('');
  const [coreSearch, setCoreSearch] = useState('');
  const [depositEquipId, setDepositEquipId] = useState('');
  const [removeFromCharOnDeposit, setRemoveFromCharOnDeposit] = useState(true);
  const [stashBusy, setStashBusy] = useState(false);

  // Skill Finder state (dynamically populated from party members' active skills)
  const [skillQuery, setSkillQuery] = useState('');
  const [taskDifficulty, setTaskDifficulty] = useState<number>(6);
  const [factorPenalties, setFactorPenalties] = useState<boolean>(true);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);

  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmDeleteParty, setConfirmDeleteParty] = useState(false);

  // Periodic tick every 15s to refresh stale presence filter (>65s)
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to Active Party (meta, participants, members, stash, shared folders, presence, carries, split purchases, notes, requests)
  useEffect(() => {
    if (!activePartyCode) {
      setPartyMeta(null);
      setPartyParticipants([]);
      setPartyMembers([]);
      setPartyStash([]);
      setPartySharedItems([]);
      setPartyPresence([]);
      setPartyCarries([]);
      setPartySplitPurchases([]);
      setPartyVehicles([]);
      setPartyNotes([]);
      setPartyActionRequests([]);
      setPartyError(null);
      return;
    }
    setPartyError(null);
    const unsubMain = subscribeToParty(
      activePartyCode,
      (meta) => setPartyMeta(meta),
      (members) => setPartyMembers(members),
      (stash) => setPartyStash(stash),
      (pres) => setPartyPresence(pres),
      (err) => setPartyError(err)
    );
    const unsubParticipants = subscribeToPartyParticipants(activePartyCode, (p) =>
      setPartyParticipants(p)
    );
    const unsubSharedItems = subscribeToPartySharedItems(activePartyCode, (items) =>
      setPartySharedItems(items)
    );
    const unsubCarries = subscribeToPartyCarries(activePartyCode, (c) => setPartyCarries(c));
    const unsubSplits = subscribeToPartySplitPurchases(activePartyCode, (s) =>
      setPartySplitPurchases(s)
    );
    const unsubVehicles = subscribeToPartyVehicles(activePartyCode, (v) =>
      setPartyVehicles(v)
    );
    const unsubNotes = subscribeToPartyNotes(activePartyCode, user?.uid || null, (n) =>
      setPartyNotes(n)
    );
    const unsubReqs = subscribeToPartyActionRequests(activePartyCode, user?.uid || null, (r) =>
      setPartyActionRequests(r)
    );
    return () => {
      unsubMain();
      unsubParticipants();
      unsubSharedItems();
      unsubCarries();
      unsubSplits();
      unsubVehicles();
      unsubNotes();
      unsubReqs();
    };
  }, [activePartyCode, user?.uid]);

  // Keep current user's name & profile picture synced in participants/{uid} if they are in the party (or own it)
  const myParticipantRecord = useMemo(
    () => (user ? partyParticipants.find((p) => p.uid === user.uid) || null : null),
    [partyParticipants, user]
  );

  useEffect(() => {
    if (!user || !partyMeta) return;
    const isOwner = partyMeta.ownerId === user.uid;
    const hasLinkedChar = partyMembers.some((m) => m.ownerId === user.uid);
    const shouldBeTracked = Boolean(myParticipantRecord || isOwner || hasLinkedChar);
    if (!shouldBeTracked) return;
    if (
      myParticipantRecord &&
      myParticipantRecord.displayName === displayName &&
      myParticipantRecord.avatarData === myAvatarData
    ) {
      return;
    }
    void upsertPartyParticipant(partyMeta.id, {
      uid: user.uid,
      displayName,
      avatarData: myAvatarData,
    }).catch(() => {});
  }, [user, partyMeta, partyMembers, myParticipantRecord, displayName, myAvatarData]);

  // Merged view of tracked Party Users (participants + any legacy linked-character owners + party host)
  const trackedUsers = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        displayName: string;
        avatarData: string;
        role: 'owner' | 'member';
        isExplicitParticipant: boolean;
        linkedChars: SharedCharacterSnapshot[];
      }
    >();
    if (partyMeta?.ownerId) {
      const ownerProf = userProfilesByUid[partyMeta.ownerId];
      map.set(partyMeta.ownerId, {
        uid: partyMeta.ownerId,
        displayName: ownerProf?.displayName?.trim() || partyMeta.ownerName || 'Host',
        avatarData:
          (user && partyMeta.ownerId === user.uid ? myAvatarData : '') ||
          ownerProf?.avatarData ||
          '',
        role: 'owner',
        isExplicitParticipant: false,
        linkedChars: [],
      });
    }
    for (const p of partyParticipants) {
      const prof = userProfilesByUid[p.uid];
      const existing = map.get(p.uid);
      const resolvedAvatar =
        (user && p.uid === user.uid ? myAvatarData : '') ||
        prof?.avatarData ||
        p.avatarData ||
        existing?.avatarData ||
        '';
      map.set(p.uid, {
        uid: p.uid,
        displayName: prof?.displayName?.trim() || p.displayName || existing?.displayName || 'Player',
        avatarData: resolvedAvatar,
        role: partyMeta && p.uid === partyMeta.ownerId ? 'owner' : p.role,
        isExplicitParticipant: true,
        linkedChars: existing?.linkedChars || [],
      });
    }
    for (const m of partyMembers) {
      const existing = map.get(m.ownerId);
      const prof = userProfilesByUid[m.ownerId];
      if (existing) {
        existing.linkedChars.push(m);
        if (!existing.avatarData && prof?.avatarData) {
          existing.avatarData = prof.avatarData;
        }
      } else {
        map.set(m.ownerId, {
          uid: m.ownerId,
          displayName: prof?.displayName?.trim() || m.ownerName || 'Player',
          avatarData:
            (user && m.ownerId === user.uid ? myAvatarData : '') ||
            prof?.avatarData ||
            '',
          role: partyMeta && m.ownerId === partyMeta.ownerId ? 'owner' : 'member',
          isExplicitParticipant: false,
          linkedChars: [m],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [partyParticipants, partyMembers, partyMeta, userProfilesByUid, user, myAvatarData]);

  // Live-fetch saved user profiles (including custom profile pictures) for all party members
  const trackedUidKey = useMemo(() => {
    const uids = new Set<string>();
    if (partyMeta?.ownerId) uids.add(partyMeta.ownerId);
    for (const p of partyParticipants) if (p.uid) uids.add(p.uid);
    for (const m of partyMembers) if (m.ownerId) uids.add(m.ownerId);
    return Array.from(uids).sort().join('|');
  }, [partyMeta?.ownerId, partyParticipants, partyMembers]);

  useEffect(() => {
    if (!user || !trackedUidKey) return;
    const uids = trackedUidKey.split('|').filter(Boolean);
    let cancelled = false;
    (async () => {
      const fetched: Record<string, UserProfileRecord | null> = {};
      await Promise.all(
        uids.map(async (uid) => {
          try {
            fetched[uid] = await getUserProfile(uid);
          } catch {
            // ignore inaccessible profile
          }
        })
      );
      if (!cancelled && Object.keys(fetched).length > 0) {
        setUserProfilesByUid((prev) => ({ ...prev, ...fetched }));
        setBrokenAvatarUids({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, trackedUidKey]);

  // Subscribe to Active Character Share
  useEffect(() => {
    if (!activeCharShareCode) {
      setCharShareMeta(null);
      setCharShareItems([]);
      setCharSharePresence([]);
      setCharShareError(null);
      return;
    }
    setCharShareError(null);
    return subscribeToCharShare(
      activeCharShareCode,
      (meta) => setCharShareMeta(meta),
      (items) => setCharShareItems(items),
      (pres) => setCharSharePresence(pres),
      (err) => setCharShareError(err)
    );
  }, [activeCharShareCode]);

  // Resolve currently viewed live character snapshot (stays live-updating!)
  const viewingSnapshot = useMemo(() => {
    if (!viewingCharId) return null;
    const pool = viewingSource === 'party' ? partyMembers : charShareItems;
    return pool.find((c) => c.id === viewingCharId) || null;
  }, [viewingCharId, viewingSource, partyMembers, charShareItems]);

  useEffect(() => {
    if (!onViewingSnapshotChange) return;
    if (!viewingSnapshot) {
      onViewingSnapshotChange(null);
      return;
    }
    onViewingSnapshotChange({
      charId: viewingSnapshot.id,
      ownerId: viewingSnapshot.ownerId,
      sourceType: viewingSource === 'party' ? 'party' : 'char_share',
    });
    return () => {
      onViewingSnapshotChange(null);
    };
  }, [viewingSnapshot, viewingSource, onViewingSnapshotChange]);

  const parsedPartyMembers = useMemo<ParsedPartyMember[]>(
    () => partyMembers.map((m) => ({ snap: m, ch: parseSharedCharacterPayload(m) })),
    [partyMembers]
  );

  // My active carrier character in this party (preferring currently loaded activeCharRecordId)
  const myCarrierMember = useMemo(() => {
    if (!user) return null;
    const myLinked = parsedPartyMembers.filter((m) => m.snap.ownerId === user.uid);
    if (myLinked.length === 0) return null;
    return myLinked.find((m) => m.snap.id === activeCharRecordId) || myLinked[0];
  }, [user, parsedPartyMembers, activeCharRecordId]);

  const carryTargetMember = useMemo(
    () => parsedPartyMembers.find((m) => m.snap.id === carryTargetCharId) || null,
    [parsedPartyMembers, carryTargetCharId]
  );

  const medicalTargetMember = useMemo(
    () => parsedPartyMembers.find((m) => m.snap.id === medicalTargetCharId) || null,
    [parsedPartyMembers, medicalTargetCharId]
  );

  const partyExportText = useMemo(() => {
    if (!exportModalOpen || !partyMeta) return '';
    return formatPartyExport({
      partyName: partyMeta.name,
      partyCode: partyMeta.id,
      partyCreditsCr: partyMeta.partyCreditsCr,
      members: parsedPartyMembers.map((m) => ({
        id: m.snap.id,
        ownerName: m.snap.ownerName,
        ch: m.ch,
      })),
      stash: partyStash.map((st) => ({
        name: st.name,
        qty: st.qty,
        unitCostCr: st.unitCostCr,
        unitMassKg: st.unitMassKg,
        category: st.category,
        addedByName: st.addedByName,
        notes: st.notes,
      })),
      mode: exportMode,
    });
  }, [exportModalOpen, partyMeta, parsedPartyMembers, partyStash, exportMode]);

  const partyExportChunks = useMemo(() => {
    if (!partyExportText) return [];
    if (exportMode === 'debug_json') return [partyExportText];
    return splitDiscordMessages(partyExportText, 1950);
  }, [partyExportText, exportMode]);

  // Dynamic Skill Finder catalog built ONLY from skills party characters actively have (+ attributes)
  const dynamicPartySkillCandidates = useMemo(
    () => buildDynamicPartySkillCandidates(parsedPartyMembers),
    [parsedPartyMembers]
  );

  // Default skill query to the first active party skill when party loads and query is empty
  useEffect(() => {
    if (!skillQuery && dynamicPartySkillCandidates.length > 0) {
      setSkillQuery(dynamicPartySkillCandidates[0].searchValue);
    }
  }, [skillQuery, dynamicPartySkillCandidates]);

  // Skill Finder evaluation
  const skillRankings = useMemo(() => {
    if (!parsedPartyMembers.length || !skillQuery.trim()) return [];
    const evals = parsedPartyMembers.map(({ snap, ch }) =>
      evaluateCharacterForSkillQuery(
        snap,
        ch,
        skillQuery,
        taskDifficulty,
        factorPenalties,
        dynamicPartySkillCandidates
      )
    );
    return evals.sort((a, b) => {
      if (b.effectiveLevel !== a.effectiveLevel) return b.effectiveLevel - a.effectiveLevel;
      if (b.odds.oddsPct !== a.odds.oddsPct) return b.odds.oddsPct - a.odds.oddsPct;
      return a.member.name.localeCompare(b.member.name);
    });
  }, [parsedPartyMembers, skillQuery, taskDifficulty, factorPenalties, dynamicPartySkillCandidates]);

  const skillSuggestions = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    if (!q) return dynamicPartySkillCandidates.slice(0, 18);
    return dynamicPartySkillCandidates
      .filter((c) => c.label.toLowerCase().includes(q) || c.searchValue.toLowerCase().includes(q))
      .slice(0, 18);
  }, [skillQuery, dynamicPartySkillCandidates]);

  const activePartySkillQuickChips = useMemo(() => {
    const trained = dynamicPartySkillCandidates
      .filter((c) => c.kind !== 'attr')
      .slice(0, 10)
      .map((c) => c.searchValue);
    return [...trained, 'AWR', 'STR', 'AGL', 'WIL'].slice(0, 12);
  }, [dynamicPartySkillCandidates]);

  // Collect all teammate items currently carried by the signed-in user in this party (for Leave Safeguard Modal)
  const myBorrowedItemsInParty = useMemo(() => {
    if (!user) return [];
    const out: Array<{
      carryId: string;
      ownerName: string;
      ownerCharName: string;
      item: CharEquipmentItem;
    }> = [];
    for (const c of partyCarries) {
      if (c.carrierUid !== user.uid) continue;
      const items = parseCarryItemsJson(c.itemsJson);
      const ownerSnap = partyMembers.find((m) => m.id === c.targetCharId);
      for (const item of items) {
        out.push({
          carryId: c.id,
          ownerName: ownerSnap?.ownerName || 'Teammate',
          ownerCharName: c.targetCharName,
          item,
        });
      }
    }
    return out;
  }, [user, partyCarries, partyMembers]);

  const filteredCoreItems = useMemo(() => {
    const q = coreSearch.trim().toLowerCase();
    const list = q
      ? CORPS_CORE_ITEMS.filter(
          (i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
        )
      : CORPS_CORE_ITEMS;
    return list.slice(0, 20);
  }, [coreSearch]);

  const isPartyPinned = activePartyCode
    ? subscriptions.some((s) => s.kind === 'party' && s.code === activePartyCode)
    : false;
  const isCharSharePinned = activeCharShareCode
    ? subscriptions.some((s) => s.kind === 'character_share' && s.code === activeCharShareCode)
    : false;

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinInput.trim();
    if (!raw) return;

    if (raw.includes('charShare=') || raw.toUpperCase().startsWith('CHAR-') || raw.toUpperCase().startsWith('ROSTER-')) {
      const code = normalizeCharShareCode(raw);
      onSelectPartyCode(null);
      onSelectCharShareCode(code);
      setJoinInput('');
      return;
    }
    if (raw.includes('share=') || raw.toUpperCase().startsWith('ARMORY-') || raw.toUpperCase().startsWith('LIB-')) {
      onOpenArmoryShare(raw);
      setJoinInput('');
      return;
    }
    const code = normalizePartyCode(raw);
    onSelectCharShareCode(null);
    onSelectPartyCode(code);
    setJoinInput('');
    try {
      await onSaveSubscription({ kind: 'party', code, title: code, ownerName: '' });
      if (user) {
        await upsertPartyParticipant(code, {
          uid: user.uid,
          displayName,
          avatarData: myAvatarData,
        });
      }
    } catch {
      // ignore invalid format error here — subscriber shows error
    }
  };

  const handleJoinPartyWithoutCharacter = async () => {
    if (!partyMeta) return;
    if (!user) {
      await onSignIn();
      return;
    }
    setJoinPartyBusy(true);
    try {
      await upsertPartyParticipant(partyMeta.id, {
        uid: user.uid,
        displayName,
        avatarData: myAvatarData,
      });
      await onSaveSubscription({
        kind: 'party',
        code: partyMeta.id,
        title: partyMeta.name,
        ownerName: partyMeta.ownerName,
      });
      onNotify(`Joined "${partyMeta.name}" as ${displayName}! You can link a character anytime later.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not join Party.');
    } finally {
      setJoinPartyBusy(false);
    }
  };

  const handleCreatePartySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await onSignIn();
      return;
    }
    setCreatingParty(true);
    try {
      const created = await createParty(user.uid, displayName, {
        name: newPartyName.trim() || 'Campaign Party',
        description: newPartyDesc.trim(),
        initialCreditsCr: Number(newPartyCredits) || 0,
        ownerAvatarData: myAvatarData,
      });
      onPartyCreated(created);
      await onSaveSubscription({
        kind: 'party',
        code: created.id,
        title: created.name,
        ownerName: created.ownerName,
      });
      onSelectCharShareCode(null);
      onSelectPartyCode(created.id);
      setCreateOpen(false);
      setNewPartyName('');
      setNewPartyDesc('');
      setNewPartyCredits('0');
      onNotify(`Created Party "${created.name}" (${created.id}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create Party.');
    } finally {
      setCreatingParty(false);
    }
  };

  const handleLinkSelectedCharacter = async (targetId?: string) => {
    if (!user || !partyMeta) {
      onNotify('Sign in with Google first to link your character.');
      return;
    }
    const pickId = targetId || charToLinkId || activeCharRecordId || cloudChars[0]?.id || '';
    const rec = cloudChars.find((c) => c.id === pickId);
    if (!rec) {
      onNotify('Save this character to Cloud first before linking it to the Party.');
      return;
    }
    setLinkBusy(true);
    try {
      await upsertPartyParticipant(partyMeta.id, {
        uid: user.uid,
        displayName,
        avatarData: myAvatarData,
      }).catch(() => {});
      await linkCharacterToParty(user.uid, displayName, partyMeta.id, rec);
      await onSaveSubscription({
        kind: 'party',
        code: partyMeta.id,
        title: partyMeta.name,
        ownerName: partyMeta.ownerName,
      });
      onNotify(`Linked "${rec.name}" to ${partyMeta.name}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not link character.');
    } finally {
      setLinkBusy(false);
    }
  };

  const handleAdjustCredits = async (delta: number) => {
    if (!partyMeta || !user) return;
    try {
      await updatePartyCredits(partyMeta.id, partyMeta.partyCreditsCr + delta);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update Party Credits.');
    }
  };

  const handleAddCustomStash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !partyMeta || !customStashName.trim()) return;
    setStashBusy(true);
    try {
      const qty = Math.max(1, Math.round(Number(customStashQty) || 1));
      const costCr = Math.max(0, Number(customStashCost) || 0);
      const massKg = Math.max(0, Number(customStashMass) || 0);
      const equipItem: CharEquipmentItem = {
        id: makeSafeId('eq'),
        name: customStashName.trim(),
        summaryText: customStashNotes.trim(),
        size: 1,
        massKg,
        costCr,
        equipped: true,
        slot: 'carried',
        av: 0,
        soak: 0,
        bt: 0,
        avPer10mm: 0,
        avPer1mm: 0,
        armorMm: 0,
        volMult: 1,
        dvSummary: '',
        rmM: 0,
        rof: '',
        initMod: 0,
        imageData: '',
        notes: customStashNotes.trim(),
        chargeTo: 'free',
      };
      await addPartyStashItem(user.uid, displayName, partyMeta.id, {
        name: equipItem.name,
        qty,
        unitCostCr: costCr,
        unitMassKg: massKg,
        category: 'custom',
        notes: equipItem.notes,
        itemJson: JSON.stringify(equipItem),
      });
      setCustomStashName('');
      setCustomStashQty('1');
      setCustomStashCost('0');
      setCustomStashMass('0');
      setCustomStashNotes('');
      onNotify(`Added "${equipItem.name}" to Party Stash.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add item to stash.');
    } finally {
      setStashBusy(false);
    }
  };

  const handleAddBuildToStash = async () => {
    if (!user || !partyMeta) return;
    const b = equipBuilds.find((x) => x.id === (selectedBuildId || equipBuilds[0]?.id));
    if (!b) return;
    setStashBusy(true);
    try {
      const equip = savedBuildToEquipment(b, false);
      equip.chargeTo = 'free';
      equip.imageData = ''; // keep stash payload compact
      await addPartyStashItem(user.uid, displayName, partyMeta.id, {
        name: b.name,
        qty: 1,
        unitCostCr: b.summary.costCr || 0,
        unitMassKg: b.summary.massKg || 0,
        category: b.category,
        notes: b.summary.primaryStat || b.notes || '',
        itemJson: JSON.stringify(equip),
      });
      onNotify(`Added Forge build "${b.name}" to Party Stash.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add build to stash.');
    } finally {
      setStashBusy(false);
    }
  };

  const handleAddCoreItemToStash = async (coreId: string) => {
    if (!user || !partyMeta) return;
    const core = CORPS_CORE_ITEMS.find((i) => i.id === coreId);
    if (!core) return;
    setStashBusy(true);
    try {
      const equip = coreItemToEquipment(core, false, 'free', false);
      await addPartyStashItem(user.uid, displayName, partyMeta.id, {
        name: core.name,
        qty: 1,
        unitCostCr: core.costCr || 0,
        unitMassKg: core.massKg || 0,
        category: core.category,
        notes: core.notes || '',
        itemJson: JSON.stringify(equip),
      });
      onNotify(`Added Core Book item "${core.name}" to Party Stash.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add Core item to stash.');
    } finally {
      setStashBusy(false);
    }
  };

  const handleDepositFromCharacter = async () => {
    if (!user || !partyMeta) return;
    const eq = activeCharacter.equipment.find(
      (i) => i.id === (depositEquipId || activeCharacter.equipment[0]?.id)
    );
    if (!eq) return;
    setStashBusy(true);
    try {
      const copy: CharEquipmentItem = { ...eq, chargeTo: 'free', imageData: '' };
      await addPartyStashItem(user.uid, displayName, partyMeta.id, {
        name: eq.name,
        qty: 1,
        unitCostCr: eq.costCr || 0,
        unitMassKg: eq.massKg || 0,
        category: eq.slot,
        notes: eq.notes || eq.dvSummary || '',
        itemJson: JSON.stringify(copy),
      });
      if (removeFromCharOnDeposit) {
        onDepositItemFromActiveCharacter(eq.id, 1);
      }
      onNotify(`Deposited "${eq.name}" into Party Stash.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not deposit item.');
    } finally {
      setStashBusy(false);
    }
  };

  const handleClaimStashItem = async (st: PartyStashItem, claimQty: number) => {
    if (!user || !partyMeta) {
      onNotify('Sign in with Google first to claim items.');
      return;
    }
    try {
      const safeQty = Math.max(1, Math.round(claimQty));
      const baseDefaults: CharEquipmentItem = {
        id: makeSafeId('eq'),
        name: st.name,
        summaryText: st.notes || '',
        size: 1,
        massKg: st.unitMassKg,
        costCr: st.unitCostCr,
        equipped: true,
        slot: 'carried',
        av: 0,
        soak: 0,
        bt: 0,
        avPer10mm: 0,
        avPer1mm: 0,
        armorMm: 0,
        volMult: 1,
        dvSummary: '',
        rmM: 0,
        rof: '',
        initMod: 0,
        imageData: '',
        notes: st.notes || '',
        chargeTo: 'free',
      };
      let parsedEquip: CharEquipmentItem;
      try {
        const raw = JSON.parse(st.itemJson || '{}') as Partial<CharEquipmentItem>;
        parsedEquip = {
          ...baseDefaults,
          ...raw,
          id: makeSafeId('eq'),
          name: safeQty > 1 ? `${raw.name || st.name} (×${safeQty})` : raw.name || st.name,
          massKg: Math.round((raw.massKg ?? st.unitMassKg) * safeQty * 1000) / 1000,
          costCr: Math.round((raw.costCr ?? st.unitCostCr) * safeQty),
          chargeTo: 'free',
        };
      } catch {
        parsedEquip = {
          ...baseDefaults,
          name: safeQty > 1 ? `${st.name} (×${safeQty})` : st.name,
          massKg: Math.round(st.unitMassKg * safeQty * 1000) / 1000,
          costCr: Math.round(st.unitCostCr * safeQty),
        };
      }
      await claimPartyStashItem(partyMeta.id, st, safeQty);
      onClaimItemToActiveCharacter(parsedEquip);
      onNotify(`Claimed ${safeQty}× "${st.name}" onto ${activeCharacter.name || 'active sheet'}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not claim item.');
    }
  };

  const handleStartSplitBill = (draft: SplitBillPrefillDraft) => {
    setSplitBillPrefill(draft);
    setPartyTab('split');
    onNotify(`Prepared Split Bill for "${draft.itemName}" — each member can dedicate their own Cr share!`);
  };

  const handleSplitCustomStashDraft = () => {
    const cleanName = customStashName.trim();
    if (!cleanName) {
      onNotify('Enter an item name first to start a Split Bill.');
      return;
    }
    const qty = Math.max(1, Math.round(Number(customStashQty) || 1));
    const unitCost = Math.max(0, Number(customStashCost) || 0);
    const unitMass = Math.max(0, Number(customStashMass) || 0);
    const totalCost = Math.round(unitCost * qty);
    const totalMass = Math.round(unitMass * qty * 1000) / 1000;
    const label = qty > 1 ? `${cleanName} (×${qty})` : cleanName;
    const equip: CharEquipmentItem = {
      id: makeSafeId('eq'),
      name: label,
      summaryText: customStashNotes.trim(),
      size: 1,
      massKg: totalMass,
      costCr: totalCost,
      equipped: false,
      slot: 'carried',
      av: 0,
      soak: 0,
      bt: 0,
      avPer10mm: 0,
      avPer1mm: 0,
      armorMm: 0,
      volMult: 1,
      dvSummary: '',
      rmM: 0,
      rof: '',
      initMod: 0,
      imageData: '',
      notes: customStashNotes.trim(),
      chargeTo: 'free',
    };
    handleStartSplitBill({
      id: makeSafeId('prefill'),
      itemName: label,
      totalCostCr: totalCost,
      unitMassKg: totalMass,
      category: 'custom',
      notes: customStashNotes.trim(),
      deliveryTarget: 'stash',
      itemJson: JSON.stringify(equip),
    });
  };

  const handleSplitForgeBuild = () => {
    const build = equipBuilds.find((b) => b.id === (selectedBuildId || equipBuilds[0]?.id));
    if (!build) return;
    if (build.category === 'vehicle') {
      const vDraft = extractVehicleFromSavedBuild(build);
      handleStartSplitBill({
        id: makeSafeId('prefill'),
        itemName: vDraft.name,
        totalCostCr: vDraft.costCr,
        unitMassKg: vDraft.massKg,
        category: 'vehicle',
        notes: vDraft.notes,
        deliveryTarget: 'vehicle',
        itemJson: serializeVehicleDraftForSplit(vDraft),
      });
      return;
    }
    const equip = savedBuildToEquipment(build, false);
    equip.chargeTo = 'free';
    equip.imageData = '';
    handleStartSplitBill({
      id: makeSafeId('prefill'),
      itemName: build.name,
      totalCostCr: Math.max(0, Math.round(build.summary.costCr || 0)),
      unitMassKg: Math.max(0, Number(build.summary.massKg) || 0),
      category: build.category,
      notes: build.summary.primaryStat || build.notes || '',
      deliveryTarget: 'stash',
      itemJson: JSON.stringify(equip),
    });
  };

  const handleSplitCoreItem = (coreId: string) => {
    const core = CORPS_CORE_ITEMS.find((i) => i.id === coreId);
    if (!core) return;
    if (isCoreVehicleItem(core)) {
      const vDraft = extractVehicleFromCoreItem(core);
      handleStartSplitBill({
        id: makeSafeId('prefill'),
        itemName: vDraft.name,
        totalCostCr: vDraft.costCr,
        unitMassKg: vDraft.massKg,
        category: 'vehicle',
        notes: vDraft.notes,
        deliveryTarget: 'vehicle',
        itemJson: serializeVehicleDraftForSplit(vDraft),
      });
      return;
    }
    const equip = coreItemToEquipment(core, false, 'free', false);
    handleStartSplitBill({
      id: makeSafeId('prefill'),
      itemName: core.name,
      totalCostCr: Math.max(0, Math.round(core.costCr || 0)),
      unitMassKg: Math.max(0, Number(core.massKg) || 0),
      category: core.category,
      notes: core.notes || '',
      deliveryTarget: 'stash',
      itemJson: JSON.stringify(equip),
    });
  };

  const copyLink = (text: string, key: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedCode(key);
      window.setTimeout(() => setCopiedCode(null), 2000);
    });
  };

  return (
    <div
      className={
        compactSidebar
          ? 'grid grid-cols-1 gap-3 text-xs min-w-0'
          : 'grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs min-w-0'
      }
    >
      {/* LEFT SIDEBAR: Join, Create, Saved Bookmarks & My Parties/Shares */}
      <div className={compactSidebar ? 'space-y-3 min-w-0' : 'lg:col-span-4 space-y-3 min-w-0'}>
        {/* Join by Code / Link */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Parties &amp; Live Shares</span>
            </h2>
            <button
              type="button"
              onClick={onOpenShareCharacterModal}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
            >
              <Share2 className="w-3 h-3" /> Share My Sheet
            </button>
          </div>

          <form onSubmit={(e) => void handleJoinCode(e)} className="flex items-stretch gap-1.5">
            <input
              type="text"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Paste Party or Share code / URL…"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
            >
              Open
            </button>
          </form>

          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{createOpen ? 'Cancel New Party' : 'Create New Party'}</span>
          </button>

          {createOpen && (
            <form
              onSubmit={(e) => void handleCreatePartySubmit(e)}
              className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2"
            >
              <input
                type="text"
                value={newPartyName}
                onChange={(e) => setNewPartyName(e.target.value)}
                placeholder="Party Name (e.g. Strike Team Omega)"
                maxLength={100}
                required
                className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
              />
              <input
                type="text"
                value={newPartyDesc}
                onChange={(e) => setNewPartyDesc(e.target.value)}
                placeholder="Campaign / GM Notes (optional)"
                maxLength={300}
                className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] text-[var(--ink-muted)]">Starting Party Cr:</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newPartyCredits}
                  onChange={(e) => setNewPartyCredits(e.target.value)}
                  className="w-28 px-2 py-1 text-xs font-mono-num text-right border border-[var(--border-line)] bg-[var(--bg-surface)]"
                />
              </div>
              <button
                type="submit"
                disabled={creatingParty}
                className="w-full py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-50"
              >
                {creatingParty ? 'Creating Party…' : 'Create & Pin Party'}
              </button>
            </form>
          )}
        </div>

        {/* Account-Synced Saved Bookmarks ("Shared With Me / Parties") */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Saved Parties &amp; Share Bookmarks ({subscriptions.length})
            </h3>
            {user && (
              <span className="text-[10px] font-mono-num text-[var(--ok)]">Account Synced</span>
            )}
          </div>
          {subscriptions.length === 0 ? (
            <p className="text-[11px] text-[var(--ink-muted)] py-2">
              Joined Parties and pinned character/armory shares will appear here and sync automatically across Web &amp; Desktop.
            </p>
          ) : (
            <div className="space-y-1.5">
              {subscriptions.map((sub) => {
                const isSelected =
                  (sub.kind === 'party' && activePartyCode === sub.code) ||
                  (sub.kind === 'character_share' && activeCharShareCode === sub.code);
                return (
                  <div
                    key={sub.id}
                    className={`border p-2 flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (sub.kind === 'party') {
                          onSelectCharShareCode(null);
                          onSelectPartyCode(sub.code);
                        } else if (sub.kind === 'character_share') {
                          onSelectPartyCode(null);
                          onSelectCharShareCode(sub.code);
                        } else {
                          onOpenArmoryShare(sub.code);
                        }
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-mono-num uppercase px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent)]">
                          {sub.kind === 'party'
                            ? 'PARTY'
                            : sub.kind === 'character_share'
                              ? 'CHAR'
                              : 'ARMORY'}
                        </span>
                        <span className="font-semibold text-[var(--ink-main)] truncate">
                          {sub.title}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono-num text-[var(--ink-muted)] truncate mt-0.5">
                        {sub.code}
                        {sub.ownerName ? ` · ${sub.ownerName}` : ''}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRemoveSubscription(sub.id)}
                      title="Remove bookmark"
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* My Hosted Parties & Character Shares quick list */}
        {(myParties.length > 0 || myCharShares.length > 0) && (
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Hosted By You
            </h3>
            <div className="space-y-1">
              {myParties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectCharShareCode(null);
                    onSelectPartyCode(p.id);
                  }}
                  className={`w-full text-left px-2 py-1.5 border flex items-center justify-between gap-2 cursor-pointer ${
                    activePartyCode === p.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)]'
                  }`}
                >
                  <span className="font-semibold truncate">{p.name}</span>
                  <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">{p.id}</span>
                </button>
              ))}
              {myCharShares.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelectPartyCode(null);
                    onSelectCharShareCode(s.id);
                  }}
                  className={`w-full text-left px-2 py-1.5 border flex items-center justify-between gap-2 cursor-pointer ${
                    activeCharShareCode === s.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)]'
                  }`}
                >
                  <span className="truncate">{s.title}</span>
                  <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">{s.id}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT MAIN AREA: Active Party OR Active Character Share */}
      <div className={compactSidebar ? 'space-y-3 min-w-0' : 'lg:col-span-8 space-y-3 min-w-0'}>
        {activePartyCode ? (
          <div className={`border border-[var(--border-line)] bg-[var(--bg-surface)] ${compactSidebar ? 'p-2.5' : 'p-3.5'} space-y-3 min-w-0`}>
            {partyError && (
              <div className="border border-[var(--danger)] bg-[var(--danger)]/10 p-3 text-[var(--danger)]">
                {partyError}
              </div>
            )}

            {partyMeta && (
              <>
                {/* Party Header */}
                <div className="pb-2.5 border-b border-[var(--border-line)] flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-[var(--ink-main)]">{partyMeta.name}</h2>
                      <span className="font-mono-num text-[11px] px-1.5 py-0.5 border border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]">
                        {partyMeta.id}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      Host: {partyMeta.ownerName} · {trackedUsers.length} User
                      {trackedUsers.length === 1 ? '' : 's'} · {partyMembers.length} Operative
                      {partyMembers.length === 1 ? '' : 's'} · Pool:{' '}
                      <strong className="font-mono-num text-[var(--ink-main)]">
                        {partyMeta.partyCreditsCr.toLocaleString()} Cr
                      </strong>
                    </div>
                    {partyMeta.description && (
                      <p className="text-[11px] text-[var(--ink-muted)] mt-1">{partyMeta.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(!user || !myParticipantRecord) && (
                      <button
                        type="button"
                        disabled={joinPartyBusy}
                        onClick={() => void handleJoinPartyWithoutCharacter()}
                        title="Join this Party group with your user profile (no character linking required)"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>{joinPartyBusy ? 'Joining…' : 'Join Party'}</span>
                      </button>
                    )}
                    {onOpenPartyChat && user && (
                      <button
                        type="button"
                        onClick={onOpenPartyChat}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>Party Chat</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExportModalOpen(true)}
                      title="Copy full party overview, wealth/equipment ledger, all character sheets, or debug JSON"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <Download className="w-3 h-3 text-[var(--accent)]" />
                      <span>Copy Party</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyLink(buildPartyUrl(partyMeta.id), 'party-url')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
                    >
                      {copiedCode === 'party-url' ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                      <span>{copiedCode === 'party-url' ? 'Copied Link' : 'Copy ?party Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyLink(partyMeta.id, 'party-code')}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] cursor-pointer"
                    >
                      {copiedCode === 'party-code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onSaveSubscription({
                          kind: 'party',
                          code: partyMeta.id,
                          title: partyMeta.name,
                          ownerName: partyMeta.ownerName,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] cursor-pointer"
                    >
                      {isPartyPinned ? (
                        <BookmarkCheck className="w-3 h-3 text-[var(--ok)]" />
                      ) : (
                        <Bookmark className="w-3 h-3" />
                      )}
                      <span>{isPartyPinned ? 'Pinned' : 'Pin Party'}</span>
                    </button>
                    {user && (
                      <button
                        type="button"
                        onClick={() => setLeavePrompt({ mode: 'leave_party' })}
                        title="Leave this Party (automatically cleans up carried items and restores weights)"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] text-[var(--warn)] hover:border-[var(--warn)] cursor-pointer"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>Leave</span>
                      </button>
                    )}
                    {user?.uid === partyMeta.ownerId && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirmDeleteParty) {
                            setConfirmDeleteParty(true);
                            return;
                          }
                          setConfirmDeleteParty(false);
                          void deleteParty(user.uid, partyMeta.id).then(() => {
                            onPartyDeleted(partyMeta.id);
                            onSelectPartyCode(null);
                            onNotify(`Deleted Party "${partyMeta.name}".`);
                          });
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] border cursor-pointer ${
                          confirmDeleteParty
                            ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-semibold'
                            : 'border-[var(--border-line)] text-[var(--danger)]'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{confirmDeleteParty ? 'Confirm Delete?' : 'Delete'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Combined Party Finances Summary */}
                <PartyCombinedWealthBanner partyMeta={partyMeta} members={parsedPartyMembers} />

                {/* Party Internal Sub-Tabs */}
                <div className="flex flex-wrap border border-[var(--border-line)] bg-[var(--bg-well)]">
                  {(
                    [
                      ['roster', `Roster (${partyMembers.length})`, Users],
                      ['equipment', 'Party Gear', Backpack],
                      ['vehicles', `Vehicles (${partyVehicles.length})`, Car],
                      ['finder', 'Skill Finder', Award],
                      ['folders', `Folders (${partySharedItems.length})`, FolderOpen],
                      ['stash', `Stash (${partyStash.length}) & Cr`, Package],
                      ['split', `Split Buy (${partySplitPurchases.length})`, Split],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPartyTab(id)}
                      className={`flex-1 min-w-[110px] py-2 px-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                        partyTab === id
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>

                {/* TAB 1: PARTY ROSTER */}
                {partyTab === 'roster' && (
                  <div className="space-y-3">
                    {/* Tracked Party Users / Members (Name, Profile Picture, Presence — Works With or Without Characters!) */}
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[var(--border-line)]">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ink-main)]">
                          <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>Party Members ({trackedUsers.length})</span>
                        </div>
                        {user ? (
                          myParticipantRecord ? (
                            <span className="text-[10px] font-mono-num text-[var(--ok)]">
                              ✓ Joined as {displayName}
                              {partyMembers.some((m) => m.ownerId === user.uid) ? '' : ' (No character linked)'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={joinPartyBusy}
                              onClick={() => void handleJoinPartyWithoutCharacter()}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>{joinPartyBusy ? 'Joining…' : 'Join Party (No Character Needed)'}</span>
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onSignIn()}
                            className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                          >
                            Sign in to Join Party
                          </button>
                        )}
                      </div>

                      {trackedUsers.length === 0 ? (
                        <p className="text-[11px] text-[var(--ink-muted)] italic py-1">
                          No users have joined this Party yet. Click &ldquo;Join Party&rdquo; above to appear in the group even without linking a character.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {trackedUsers.map((u) => {
                            const isMe = Boolean(user && user.uid === u.uid);
                            const canKick = Boolean(
                              user &&
                                user.uid === partyMeta.ownerId &&
                                u.uid !== partyMeta.ownerId &&
                                u.isExplicitParticipant
                            );
                            const pres = partyPresence.find(
                              (p) => p.uid === u.uid && nowTick - p.updatedAtMs < 65_000
                            );
                            const initials = u.displayName
                              .trim()
                              .split(/\s+/)
                              .map((w) => w[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase() || '?';
                            return (
                              <div
                                key={u.uid}
                                className="flex items-center justify-between gap-2 p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] min-w-0"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => setProfileTarget({ uid: u.uid, displayName: u.displayName })}
                                    title={`View ${u.displayName}'s profile, copy ID, or send friend request`}
                                    className="relative w-9 h-9 shrink-0 border border-[var(--border-line)] hover:border-[var(--accent)] bg-[var(--bg-well)] flex items-center justify-center overflow-hidden cursor-pointer transition-colors"
                                  >
                                    {u.avatarData && !brokenAvatarUids[u.uid] ? (
                                      <img
                                        src={u.avatarData}
                                        alt={u.displayName}
                                        className="w-full h-full object-cover"
                                        referrerPolicy="no-referrer"
                                        onError={() =>
                                          setBrokenAvatarUids((prev) => ({ ...prev, [u.uid]: true }))
                                        }
                                      />
                                    ) : (
                                      <span className="text-[11px] font-mono-num font-bold text-[var(--ink-muted)]">
                                        {initials}
                                      </span>
                                    )}
                                    <span
                                      title={
                                        pres
                                          ? pres.state === 'idle'
                                            ? 'Idle'
                                            : pres.state === 'editing'
                                              ? 'Editing Sheet'
                                              : pres.state === 'viewing'
                                                ? 'Viewing Sheet'
                                                : 'Online'
                                          : 'Offline'
                                      }
                                      className={`absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full border border-[var(--bg-surface)] ${
                                        !pres
                                          ? 'bg-zinc-400'
                                          : pres.state === 'idle'
                                            ? 'bg-amber-500'
                                            : 'bg-emerald-500'
                                      }`}
                                    />
                                  </button>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => setProfileTarget({ uid: u.uid, displayName: u.displayName })}
                                        title={`View ${u.displayName}'s profile & characters`}
                                        className="font-semibold text-xs text-[var(--ink-main)] hover:text-[var(--accent)] hover:underline truncate cursor-pointer"
                                      >
                                        {u.displayName}
                                      </button>
                                      {u.role === 'owner' && (
                                        <span className="text-[9px] font-mono-num uppercase px-1 py-0.25 bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[var(--accent)] shrink-0">
                                          Host
                                        </span>
                                      )}
                                      {isMe && (
                                        <span className="text-[9px] font-mono-num text-[var(--ink-muted)] shrink-0">
                                          (You)
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-[var(--ink-muted)] truncate">
                                      {u.linkedChars.length > 0
                                        ? `Char: ${u.linkedChars.map((c) => c.name).join(', ')}`
                                        : 'No character linked'}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {!isMe && user && onOpenDmWithUser && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenDmWithUser(u.uid, u.displayName)}
                                      title={`Direct message ${u.displayName}`}
                                      className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[var(--accent)] cursor-pointer"
                                    >
                                      <MessageSquare className="w-3 h-3" />
                                    </button>
                                  )}
                                  {canKick && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void leavePartyParticipant(partyMeta.id, u.uid).then(() =>
                                          onNotify(`Removed ${u.displayName} from Party members.`)
                                        )
                                      }
                                      title={`Remove ${u.displayName} from Party`}
                                      className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Link Cloud Character Bar */}
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex flex-wrap items-center justify-between gap-2">
                      {user ? (
                        <>
                          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                            <select
                              value={charToLinkId || activeCharRecordId || cloudChars[0]?.id || ''}
                              onChange={(e) => setCharToLinkId(e.target.value)}
                              className="flex-1 min-w-[160px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            >
                              {cloudChars.length === 0 ? (
                                <option value="">No Cloud characters saved yet</option>
                              ) : (
                                cloudChars.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name} ({c.folder || 'General'})
                                  </option>
                                ))
                              )}
                            </select>
                            <button
                              type="button"
                              disabled={linkBusy || cloudChars.length === 0}
                              onClick={() => void handleLinkSelectedCharacter()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>{linkBusy ? 'Linking…' : 'Link Cloud Character'}</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onSignIn()}
                          className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                        >
                          Sign in to Link Your Character
                        </button>
                      )}
                    </div>

                    {parsedPartyMembers.length === 0 ? (
                      <p className="text-center text-[var(--ink-muted)] py-6 border border-dashed border-[var(--border-line)]">
                        No characters linked to this Party yet. You can still stay in the Party above without a character, or link a Cloud character anytime!
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2.5">
                        {parsedPartyMembers.map(({ snap, ch }) => {
                          const carryAdj = getMemberCarryAdjustment(snap.id, partyCarries);
                          const d = calcCharacter(ch, carryAdj);
                          const dmg = computeMemberDamageSummary(ch);
                          const isOwn = Boolean(user && user.uid === snap.ownerId);
                          const canUnlink = Boolean(
                            user && (user.uid === snap.ownerId || user.uid === partyMeta.ownerId)
                          );
                          const isExpanded = Boolean(expandedSheetIds[snap.id]);
                          const isPolicyOpen = Boolean(expandedPolicyIds[snap.id]);
                          const isNotesOpen = Boolean(expandedNotesIds[snap.id]);
                          const charNotesCount = partyNotes.filter((n) => n.targetCharId === snap.id).length;
                          const carryPolicy = resolveMemberCarryPolicy(snap);
                          const medicalPolicy = resolveMemberMedicalPolicy(snap);
                          const blockedByTarget = Boolean(
                            user && resolveMemberBlockedUids(snap).includes(user.uid)
                          );
                          const carryAllowed = carryPolicy !== 'deny' && !blockedByTarget;
                          const medicalAllowed = medicalPolicy !== 'deny' && !blockedByTarget;
                          const myCarryOfTarget = myCarrierMember
                            ? partyCarries.find(
                                (c) =>
                                  c.carrierCharId === myCarrierMember.snap.id &&
                                  c.targetCharId === snap.id
                              ) || null
                            : null;

                          return (
                            <div
                              key={snap.id}
                              className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2 min-w-0"
                            >
                              {/* Row 1: Portrait + Name + Owner/Occupation + Presence */}
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div className="w-11 h-11 border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0 overflow-hidden flex items-center justify-center">
                                  <CharacterPortrait
                                    character={ch}
                                    cloudScope={{
                                      kind: 'party_member',
                                      partyCode: partyMeta.id,
                                      uid: snap.ownerId,
                                      charId: snap.id,
                                    }}
                                    fallbackScope={
                                      isOwn && user?.uid
                                        ? { kind: 'user', uid: user.uid, charId: snap.id }
                                        : undefined
                                    }
                                    alt={snap.name}
                                    className="w-full h-full object-contain bg-[var(--bg-well)]"
                                    fallback={<Users className="w-4 h-4 text-[var(--ink-muted)]" />}
                                  />
                                </div>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
                                    <span className="font-bold text-sm text-[var(--ink-main)] break-words">
                                      {snap.name}
                                    </span>
                                    <PresenceStatusBadge
                                      charId={snap.id}
                                      ownerId={snap.ownerId}
                                      privacy={snap.presencePrivacy}
                                      presence={partyPresence}
                                      nowMs={nowTick}
                                    />
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] min-w-0">
                                    <span className="truncate">{snap.occupation || 'Operative'}</span>
                                    <span>·</span>
                                    <UserAvatarBadge
                                      uid={snap.ownerId}
                                      displayName={snap.ownerName}
                                      size="xs"
                                      onClick={() =>
                                        setProfileTarget({ uid: snap.ownerId, displayName: snap.ownerName })
                                      }
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setProfileTarget({ uid: snap.ownerId, displayName: snap.ownerName })
                                      }
                                      title="View player profile, add friend, or inspect characters"
                                      className="truncate hover:text-[var(--accent)] hover:underline cursor-pointer"
                                    >
                                      {snap.ownerName}
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Row 2: Character Info & Vitals Rows */}
                              <div className="space-y-1.5 min-w-0">
                                <div className="font-mono-num text-[10.5px] text-[var(--ink-main)] flex flex-wrap gap-1.5">
                                  <span className="whitespace-nowrap px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                    HLT <strong>{d.currentHlt}</strong>/{ch.attrs.HLT}
                                  </span>
                                  <span
                                    className={`whitespace-nowrap px-1.5 py-0.5 border ${
                                      dmg.totalNl > 0 || dmg.totalLt > 0
                                        ? 'border-[var(--danger)]/60 bg-[var(--danger)]/10 text-[var(--danger)] font-bold'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                    }`}
                                  >
                                    Dmg NL {dmg.totalNl} / LT {dmg.totalLt}
                                  </span>
                                  <span
                                    className={`whitespace-nowrap px-1.5 py-0.5 border ${
                                      dmg.maxImp > 0 || dmg.wholeImp > 0
                                        ? 'border-[var(--warn)]/70 bg-[var(--warn)]/12 text-[var(--warn)] font-bold'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                    }`}
                                  >
                                    Imp {dmg.wholeImp > 0 ? `Body -${dmg.wholeImp}` : dmg.maxImp > 0 ? `Max -${dmg.maxImp}` : '0'}
                                  </span>
                                  <span className="whitespace-nowrap px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                    Exert {d.totalExertionUsed}
                                    {d.exertionPenalty > 0 ? ` (-${d.exertionPenalty})` : ''}
                                  </span>
                                  <span className="whitespace-nowrap px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                    Load {d.carriedMassKg} kg
                                    {d.encumbrancePenalty !== 0 ? ` (${d.encumbrancePenalty})` : ''}
                                  </span>
                                  {dmg.activeBleeders > 0 && (
                                    <span className="whitespace-nowrap px-1.5 py-0.5 border border-[var(--danger)] bg-[var(--danger)] text-white font-bold">
                                      {dmg.activeBleeders} Bleed!
                                    </span>
                                  )}
                                </div>

                                {(carryAdj.carryingRecords.length > 0 || carryAdj.carriedByRecords.length > 0) && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {carryAdj.carryingRecords.map((cr) => (
                                      <span
                                        key={cr.id}
                                        className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]"
                                      >
                                        Carrying {cr.targetCharName}
                                        {cr.carryBody ? ' (Body' : ' ('}
                                        {cr.carryBody && cr.itemIds.length > 0 ? ' + ' : ''}
                                        {cr.itemIds.length > 0 ? `${cr.itemIds.length} gear` : ''}
                                        {`, +${cr.totalCarriedMassKg} kg)`}
                                      </span>
                                    ))}
                                    {carryAdj.carriedByRecords.map((cr) => (
                                      <span
                                        key={cr.id}
                                        className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--warn)]/60 bg-[var(--warn)]/12 text-[var(--warn)]"
                                      >
                                        {cr.carryBody ? 'Carried' : `${cr.itemIds.length} gear carried`} by{' '}
                                        {cr.carrierCharName}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Row 3: Sheet Options Underneath */}
                              <div className="pt-2 border-t border-[var(--border-line)] flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSheetIds((prev) => ({
                                      ...prev,
                                      [snap.id]: !prev[snap.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                                >
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                  <span>{isExpanded ? 'Hide Sheet' : 'Simple Sheet'}</span>
                                </button>
                                {(onOpenInLiveTab || (isOwn && onOpenOwnCharacter)) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isOwn && onOpenOwnCharacter) {
                                        onOpenOwnCharacter(snap.id, ch);
                                      } else if (onOpenInLiveTab) {
                                        onOpenInLiveTab('party', partyMeta.id, snap, partyPresence);
                                      }
                                    }}
                                    title={
                                      isOwn
                                        ? 'Open your own character in an editable Character Sheet Tab'
                                        : 'Open this operative as a live-updating read-only Character Tab'
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer whitespace-nowrap"
                                  >
                                    <FolderOpen className="w-3 h-3" /> {isOwn ? 'Edit Tab' : 'Tab'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewingSource('party');
                                    setViewingCharId(snap.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[var(--accent-sec)] text-white cursor-pointer whitespace-nowrap"
                                >
                                  <Eye className="w-3 h-3" /> Full
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedNotesIds((prev) => ({
                                      ...prev,
                                      [snap.id]: !prev[snap.id],
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] border cursor-pointer whitespace-nowrap ${
                                    isNotesOpen || charNotesCount > 0
                                      ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                  }`}
                                >
                                  <StickyNote className="w-3 h-3" />
                                  <span>Notes{charNotesCount > 0 ? ` (${charNotesCount})` : ''}</span>
                                </button>
                                {!isOwn && user && onOpenDmWithUser && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenDmWithUser(snap.ownerId, snap.ownerName)}
                                    title="Send an end-to-end encrypted direct message"
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                                  >
                                    <MessageSquare className="w-3 h-3 text-[var(--accent)]" /> DM
                                  </button>
                                )}
                                {!isOwn && myCarrierMember && carryAllowed && (
                                  <button
                                    type="button"
                                    onClick={() => setCarryTargetCharId(snap.id)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold border cursor-pointer whitespace-nowrap ${
                                      myCarryOfTarget
                                        ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                                    }`}
                                  >
                                    <Hand className="w-3 h-3" />
                                    <span>
                                      {myCarryOfTarget
                                        ? 'Carrying…'
                                        : carryPolicy === 'ask'
                                          ? 'Ask Carry'
                                          : 'Carry / Gear'}
                                    </span>
                                  </button>
                                )}
                                {!isOwn && myCarrierMember && medicalAllowed && (
                                  <button
                                    type="button"
                                    onClick={() => setMedicalTargetCharId(snap.id)}
                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold border cursor-pointer whitespace-nowrap ${
                                      dmg.activeBleeders > 0
                                        ? 'border-[var(--danger)] bg-[var(--danger)]/15 text-[var(--danger)]'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--danger)]'
                                    }`}
                                  >
                                    <HeartPulse className="w-3 h-3" />
                                    <span>{medicalPolicy === 'ask' ? 'Ask First Aid' : 'First Aid'}</span>
                                  </button>
                                )}
                                {isOwn && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedPolicyIds((prev) => ({
                                        ...prev,
                                        [snap.id]: !prev[snap.id],
                                      }))
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] border cursor-pointer whitespace-nowrap ${
                                      carryAdj.carriedByRecords.length > 0
                                        ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)] font-semibold'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                    }`}
                                  >
                                    <Shield className="w-3 h-3" />
                                    <span>
                                      Permissions
                                      {carryAdj.carriedByRecords.length > 0
                                        ? ` (${carryAdj.carriedByRecords.length})`
                                        : ''}
                                    </span>
                                  </button>
                                )}
                                {canUnlink && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isOwn) {
                                        setLeavePrompt({
                                          mode: 'unlink_char',
                                          charId: snap.id,
                                          charName: snap.name,
                                        });
                                      } else {
                                        void unlinkCharacterFromParty(partyMeta.id, snap.id).then(
                                          () => onNotify(`Unlinked "${snap.name}" from Party.`)
                                        );
                                      }
                                    }}
                                    className="px-2 py-1 text-[10.5px] border border-[var(--border-line)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer whitespace-nowrap"
                                  >
                                    Unlink
                                  </button>
                                )}
                              </div>

                              {/* Inline Simplified Character Sheet Preview */}
                              {isExpanded && (
                                <PartyMemberSimplifiedSheet ch={ch} carryAdj={carryAdj} />
                              )}

                              {/* Party / Private Notes on this Character */}
                              {isNotesOpen && (
                                <PartyCharacterNotesPanel
                                  partyCode={partyMeta.id}
                                  targetCharId={snap.id}
                                  targetCharName={snap.name}
                                  user={user}
                                  partyOwnerId={partyMeta.ownerId}
                                  notes={partyNotes}
                                  onNotify={onNotify}
                                />
                              )}

                              {/* Unified Owner Permissions (Carry + Medical + Blocklist + Undo) */}
                              {isOwn && (isPolicyOpen || carryAdj.carriedByRecords.length > 0) && (
                                <OwnerCarryPolicyPanel
                                  partyCode={partyMeta.id}
                                  myMember={{ snap, ch }}
                                  otherMembers={parsedPartyMembers.filter((m) => m.snap.id !== snap.id)}
                                  carriesTargetingMe={carryAdj.carriedByRecords}
                                  recentMedicalActions={partyActionRequests}
                                  onUndoMedicalAction={onUndoActionRequest}
                                  onNotify={onNotify}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: PARTY-WIDE EQUIPMENT DIRECTORY */}
                {partyTab === 'equipment' && (
                  <PartyEquipmentDirectoryTab
                    user={user}
                    partyCode={partyMeta.id}
                    members={parsedPartyMembers}
                    carries={partyCarries}
                    myCarrierChar={myCarrierMember}
                    onNotify={onNotify}
                  />
                )}

                {/* TAB 2.5: GROUP VEHICLES & MOUNTS */}
                {partyTab === 'vehicles' && (
                  <PartyVehiclesTab
                    user={user}
                    partyMeta={partyMeta}
                    vehicles={partyVehicles}
                    members={parsedPartyMembers}
                    allBuilds={allBuilds}
                    partySharedItems={partySharedItems}
                    activeCharacter={activeCharacter}
                    onStartSplitBill={handleStartSplitBill}
                    onNotify={onNotify}
                    onLogActivity={(summary, detail) => onLogActivity?.('stash', summary, detail)}
                  />
                )}

                {/* TAB 3: WHO HAS THE BEST SKILL FOR X TEST? (DYNAMICALLY BUILT FROM ACTIVE PARTY SKILLS) */}
                {partyTab === 'finder' && (
                  <div className="space-y-3">
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                          Who Has the Best Skill for X Test? (Active Party Skills)
                        </div>
                        <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                          {dynamicPartySkillCandidates.filter((c) => c.kind !== 'attr').length} unique skills across{' '}
                          {parsedPartyMembers.length} operative{parsedPartyMembers.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-8 relative">
                          <label className="block text-[10px] text-[var(--ink-muted)] mb-0.5">
                            Pick an active party skill, sub-skill, or Attribute (or type any custom skill)
                          </label>
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={skillQuery}
                              onFocus={() => setShowSuggestions(true)}
                              onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
                              onChange={(e) => {
                                setSkillQuery(e.target.value);
                                setShowSuggestions(true);
                              }}
                              placeholder="Search skills your party actively has, or type an attribute (AWR, STR)…"
                              className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                          </div>
                          {showSuggestions && skillSuggestions.length > 0 && (
                            <div className="absolute z-20 left-0 right-0 mt-0.5 max-h-56 overflow-y-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg">
                              {skillSuggestions.map((cand) => (
                                <button
                                  key={cand.key}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setSkillQuery(cand.searchValue);
                                    setShowSuggestions(false);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-[var(--accent-soft)] border-b border-[var(--border-line)]/40 cursor-pointer flex items-center justify-between gap-2"
                                >
                                  <span className="truncate">{cand.label}</span>
                                  <span className="text-[10px] font-mono-num text-[var(--ink-muted)] shrink-0">
                                    {cand.kind === 'attr'
                                      ? `Max ${cand.maxLevel}`
                                      : `${cand.memberCount}× · Top ${cand.maxLevel}`}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[10px] text-[var(--ink-muted)] mb-0.5">
                            Task Difficulty (CORPS 1d10)
                          </label>
                          <CompactNumInput
                            min={0}
                            value={taskDifficulty}
                            onChange={(n) =>
                              setTaskDifficulty(Math.max(0, Math.round(n)))
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                          />
                        </div>
                      </div>

                      {/* Dynamic Quick-Pick Chips from Active Party Skills */}
                      <div className="flex flex-wrap gap-1">
                        {activePartySkillQuickChips.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setSkillQuery(preset)}
                            className={`px-2 py-0.5 text-[10px] font-mono-num border cursor-pointer ${
                              skillQuery.toLowerCase() === preset.toLowerCase()
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>

                      <label className="inline-flex items-center gap-2 text-[11px] cursor-pointer pt-0.5">
                        <input
                          type="checkbox"
                          checked={factorPenalties}
                          onChange={(e) => setFactorPenalties(e.target.checked)}
                        />
                        <span>Factor current Exertion &amp; Whole-Body Impairment penalties</span>
                      </label>
                    </div>

                    {skillRankings.length === 0 ? (
                      <p className="text-center text-[var(--ink-muted)] py-6 border border-dashed border-[var(--border-line)]">
                        Link party members in the Roster tab to compare skills live.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {skillRankings.map((ev, idx) => (
                          <div
                            key={ev.member.id}
                            className={`border p-2.5 flex flex-wrap items-center justify-between gap-2 ${
                              idx === 0
                                ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`font-mono-num text-[11px] font-bold px-1.5 py-0.5 ${
                                    idx === 0
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                      : 'border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {idx === 0 ? '#1 BEST' : `#${idx + 1}`}
                                </span>
                                <span className="font-bold text-[var(--ink-main)]">
                                  {ev.member.name}
                                </span>
                                <span className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]">
                                  {ev.badge}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                                {ev.pathLabel}
                                {ev.penalty > 0 ? ` − ${ev.penalty} Pen = ${ev.effectiveLevel}` : ''}
                              </div>
                            </div>

                            <div className="text-right font-mono-num shrink-0">
                              <div className="text-sm font-bold text-[var(--ink-main)]">
                                Eff. Lvl {ev.effectiveLevel}
                              </div>
                              <div
                                className={`text-[11px] font-semibold ${
                                  ev.odds.oddsPct >= 80
                                    ? 'text-[var(--ok)]'
                                    : ev.odds.oddsPct >= 40
                                      ? 'text-[var(--accent)]'
                                      : 'text-[var(--danger)]'
                                }`}
                              >
                                vs Diff {taskDifficulty}:{' '}
                                {ev.odds.oddsPct === 100
                                  ? 'Auto (100%)'
                                  : ev.odds.target && ev.odds.target > 1
                                    ? `${ev.odds.target}- (${ev.odds.oddsPct}%)`
                                    : `${ev.odds.label} (${ev.odds.oddsPct}%)`}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: SHARED POWERS & ITEMS FOLDERS */}
                {partyTab === 'folders' && (() => {
                  const q = folderSearch.trim().toLowerCase();
                  const filteredShared = partySharedItems.filter((it) => {
                    if (folderFilterKind !== 'all' && it.kind !== folderFilterKind) return false;
                    if (!q) return true;
                    return (
                      it.name.toLowerCase().includes(q) ||
                      it.folder.toLowerCase().includes(q) ||
                      it.ownerName.toLowerCase().includes(q) ||
                      (it.notes || '').toLowerCase().includes(q)
                    );
                  });

                  const groupsMap = new Map<
                    string,
                    { key: string; folder: string; ownerId: string; ownerName: string; items: PartySharedItem[] }
                  >();
                  for (const it of filteredShared) {
                    const gKey = `${it.ownerId}::${it.folder}`;
                    const g = groupsMap.get(gKey) || {
                      key: gKey,
                      folder: it.folder,
                      ownerId: it.ownerId,
                      ownerName: it.ownerName,
                      items: [],
                    };
                    g.items.push(it);
                    groupsMap.set(gKey, g);
                  }
                  const folderGroups = Array.from(groupsMap.values()).sort((a, b) =>
                    a.folder.localeCompare(b.folder)
                  );
                  const activePublishFolder = selectedShareFolder || myFoldersWithCounts[0]?.folder || '';
                  const activeFolderEntry =
                    myFoldersWithCounts.find((f) => f.folder === activePublishFolder) || null;

                  return (
                    <div className="space-y-3">
                      {/* Publish one of your own Forge/Powers folders directly to this Party */}
                      {user && onShareFolderToParty && (
                        <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Share My Powers / Items Folder to Party</span>
                          </div>
                          {myFoldersWithCounts.length === 0 ? (
                            <p className="text-[11px] text-[var(--ink-muted)]">
                              Save Powers or Equipment builds in the Forge / Powers Forge first, then publish any folder here so every player can add them with one click.
                            </p>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={activePublishFolder}
                                onChange={(e) => setSelectedShareFolder(e.target.value)}
                                className="flex-1 min-w-[180px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                              >
                                {myFoldersWithCounts.map((f) => (
                                  <option key={f.folder} value={f.folder}>
                                    {f.folder} ({f.powers} powers, {f.items} items)
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={sharingFolderBusy || !activeFolderEntry}
                                onClick={async () => {
                                  if (!activeFolderEntry) return;
                                  setSharingFolderBusy(true);
                                  try {
                                    await onShareFolderToParty(
                                      partyMeta.id,
                                      activeFolderEntry.folder,
                                      activeFolderEntry.builds
                                    );
                                  } finally {
                                    setSharingFolderBusy(false);
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40 whitespace-nowrap"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                                <span>{sharingFolderBusy ? 'Sharing…' : 'Share Folder'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Search & Kind Filters */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {(
                            [
                              ['all', `All (${partySharedItems.length})`],
                              ['power', `Powers (${partySharedItems.filter((i) => i.kind === 'power').length})`],
                              ['item', `Items (${partySharedItems.filter((i) => i.kind === 'item').length})`],
                            ] as const
                          ).map(([k, lbl]) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setFolderFilterKind(k)}
                              className={`px-2 py-1 text-[11px] font-medium border cursor-pointer ${
                                folderFilterKind === k
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                        <div className="relative flex-1 min-w-[160px] max-w-xs">
                          <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={folderSearch}
                            onChange={(e) => setFolderSearch(e.target.value)}
                            placeholder="Filter shared powers & items…"
                            className="w-full pl-7 pr-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                          />
                        </div>
                      </div>

                      {folderGroups.length === 0 ? (
                        <div className="text-center text-[var(--ink-muted)] py-6 px-3 border border-dashed border-[var(--border-line)] space-y-1">
                          <p className="font-semibold text-[var(--ink-main)]">
                            {partySharedItems.length === 0
                              ? 'No Powers or Items folders shared with this Party yet.'
                              : 'No shared entries match your current filter.'}
                          </p>
                          <p className="text-[11px]">
                            Players or GMs can share any Powers or Armory folder above (or directly from Powers Forge &amp; Saved Library) so teammates can inspect &amp; add powers/items straight onto their character sheets.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {folderGroups.map((group) => {
                            const canManageGroup = Boolean(
                              user && (user.uid === group.ownerId || user.uid === partyMeta.ownerId)
                            );
                            return (
                              <div
                                key={group.key}
                                className="border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                              >
                                <div className="px-2.5 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FolderOpen className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                    <span className="font-bold text-xs text-[var(--ink-main)] truncate">
                                      {group.folder}
                                    </span>
                                    <span className="text-[10.5px] text-[var(--ink-muted)] shrink-0">
                                      by {group.ownerName} · {group.items.length} entr{group.items.length === 1 ? 'y' : 'ies'}
                                    </span>
                                  </div>
                                  {canManageGroup && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void deletePartySharedFolder(partyMeta.id, group.items).then(() =>
                                          onNotify(`Removed shared folder "${group.folder}" from Party.`)
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" /> Unshare Folder
                                    </button>
                                  )}
                                </div>

                                <div className="p-2 grid grid-cols-1 gap-2">
                                  {group.items.map((it) => {
                                    const canRemoveItem = Boolean(
                                      user && (user.uid === it.ownerId || user.uid === partyMeta.ownerId)
                                    );
                                    const build = partySharedItemToBuild(it);

                                    if (it.kind === 'power') {
                                      const pwrInput = normalizePowerInput(
                                        build.payload as Partial<PowerBuilderInput>
                                      );
                                      const calc = calcCorpsPower(pwrInput);
                                      const entry = powerToCharEntry(pwrInput, calc);
                                      const hasArmorOrBuff =
                                        pwrInput.powerType === 'armor' ||
                                        pwrInput.powerType === 'add' ||
                                        (entry.statModifiers && entry.statModifiers.length > 0);
                                      const modSummary =
                                        entry.statModifiers && entry.statModifiers.length > 0
                                          ? entry.statModifiers
                                              .map((m) =>
                                                `${m.target.toUpperCase()} ${m.delta >= 0 ? `+${m.delta}` : m.delta}`
                                              )
                                              .join(', ')
                                          : '';

                                      return (
                                        <div
                                          key={it.id}
                                          className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5 flex flex-wrap items-start justify-between gap-2"
                                        >
                                          <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                              <span className="font-bold text-xs text-[var(--ink-main)]">
                                                {it.name}
                                              </span>
                                              <span className="text-[10px] font-mono-num px-1.5 py-0.25 border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]">
                                                {calc.typeDef?.label || 'Power'}
                                              </span>
                                              <span className="text-[10px] font-mono-num px-1.5 py-0.25 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]">
                                                {entry.spCost} SP{entry.apCost > 0 ? ` · ${entry.apCost} AP` : ''}
                                              </span>
                                              {hasArmorOrBuff && (
                                                <span className="text-[10px] font-mono-num px-1.5 py-0.25 border border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 font-semibold">
                                                  {modSummary || 'Sheet Buff / Armor'}
                                                </span>
                                              )}
                                            </div>
                                            <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                                              {it.summary.primaryStat || calc.effectSummary || calc.categoryBreakdown}
                                              {it.summary.secondaryStat ? ` · ${it.summary.secondaryStat}` : ''}
                                            </div>
                                            {it.notes && (
                                              <p className="text-[11px] text-[var(--ink-muted)]">{it.notes}</p>
                                            )}
                                          </div>
                                          <div className="flex flex-wrap items-center gap-1 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (onAddPowerToActiveCharacter) {
                                                  onAddPowerToActiveCharacter({
                                                    ...entry,
                                                    id: makeSafeId('pwr'),
                                                  });
                                                } else {
                                                  onNotify('Open a CORPS character sheet to add this power.');
                                                }
                                              }}
                                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
                                            >
                                              <Plus className="w-3 h-3" />
                                              <span>Add to {activeCharacter.name || 'Sheet'}</span>
                                            </button>
                                            {onSaveSharedBuildCopy && (
                                              <button
                                                type="button"
                                                onClick={() => void onSaveSharedBuildCopy(build)}
                                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                                              >
                                                <Download className="w-3 h-3" /> Save Copy
                                              </button>
                                            )}
                                            {canRemoveItem && (
                                              <button
                                                type="button"
                                                onClick={() => void deletePartySharedItem(partyMeta.id, it.id)}
                                                title="Remove from party shared folder"
                                                className="p-1 border border-[var(--border-line)] text-[var(--danger)] cursor-pointer"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    }

                                    return (
                                      <div
                                        key={it.id}
                                        className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5 flex flex-wrap items-start justify-between gap-2"
                                      >
                                        <div className="min-w-0 flex-1 space-y-1">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <Package className="w-3.5 h-3.5 text-[var(--accent-sec)] shrink-0" />
                                            <span className="font-bold text-xs text-[var(--ink-main)]">
                                              {it.name}
                                            </span>
                                            <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.25 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                                              {it.category} · TL {it.tl}
                                            </span>
                                            <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                              {it.summary.massKg} kg · {it.summary.costCr.toLocaleString()} Cr
                                            </span>
                                          </div>
                                          {(it.summary.primaryStat || it.summary.dvSummary || it.summary.avSummary) && (
                                            <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                                              {[it.summary.primaryStat, it.summary.dvSummary, it.summary.avSummary]
                                                .filter(Boolean)
                                                .join(' · ')}
                                            </div>
                                          )}
                                          {it.notes && (
                                            <p className="text-[11px] text-[var(--ink-muted)]">{it.notes}</p>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const equip = savedBuildToEquipment(build, false);
                                              equip.chargeTo = 'free';
                                              onClaimItemToActiveCharacter(equip);
                                            }}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
                                          >
                                            <Plus className="w-3 h-3" />
                                            <span>Add to {activeCharacter.name || 'CORPS'}</span>
                                          </button>
                                          {onAddBuildToSpaceTime && (
                                            <button
                                              type="button"
                                              onClick={() => onAddBuildToSpaceTime(build)}
                                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer whitespace-nowrap"
                                            >
                                              + SpaceTime
                                            </button>
                                          )}
                                          {onSaveSharedBuildCopy && (
                                            <button
                                              type="button"
                                              onClick={() => void onSaveSharedBuildCopy(build)}
                                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                                            >
                                              <Download className="w-3 h-3" /> Save Copy
                                            </button>
                                          )}
                                          {canRemoveItem && (
                                            <button
                                              type="button"
                                              onClick={() => void deletePartySharedItem(partyMeta.id, it.id)}
                                              title="Remove from party shared folder"
                                              className="p-1 border border-[var(--border-line)] text-[var(--danger)] cursor-pointer"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* TAB 5: PARTY STASH & CREDITS POOL */}
                {partyTab === 'stash' && (
                  <div className="space-y-3">
                    {/* Shared Credits Pool */}
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Coins className="w-4 h-4 text-[var(--accent)]" />
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                            Shared Party Credits Pool
                          </div>
                          <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                            {partyMeta.partyCreditsCr.toLocaleString()} Cr
                          </div>
                        </div>
                      </div>

                      {user && (
                        <div className="flex flex-wrap items-center gap-1">
                          {[-500, -100, 100, 500, 1000].map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => void handleAdjustCredits(d)}
                              className="px-2 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              {d > 0 ? `+${d}` : d}
                            </button>
                          ))}
                          <input
                            type="text"
                            inputMode="numeric"
                            value={creditsDeltaInput}
                            onChange={(e) => setCreditsDeltaInput(e.target.value)}
                            placeholder="±Cr"
                            className="w-20 px-1.5 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const n = Math.round(Number(creditsDeltaInput) || 0);
                              if (n !== 0) {
                                void handleAdjustCredits(n);
                                setCreditsDeltaInput('');
                              }
                            }}
                            className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                          >
                            Apply
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Add to Party Stash */}
                    {user && (
                      <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
                        <div className="flex flex-wrap gap-1 border-b border-[var(--border-line)] pb-2">
                          {(
                            [
                              ['custom', 'Custom Loot'],
                              ['build', `From Forge (${equipBuilds.length})`],
                              ['core', 'Core Book Items'],
                              ['deposit', `Deposit from Sheet (${activeCharacter.equipment.length})`],
                            ] as const
                          ).map(([m, lbl]) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setStashAddMode(m)}
                              className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                                stashAddMode === m
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>

                        {stashAddMode === 'custom' && (
                          <form onSubmit={(e) => void handleAddCustomStash(e)} className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={customStashName}
                              onChange={(e) => setCustomStashName(e.target.value)}
                              placeholder="Item name"
                              required
                              className="col-span-2 sm:col-span-4 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              value={customStashQty}
                              onChange={(e) => setCustomStashQty(e.target.value)}
                              placeholder="Qty"
                              className="sm:col-span-2 px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              value={customStashCost}
                              onChange={(e) => setCustomStashCost(e.target.value)}
                              placeholder="Cr"
                              className="sm:col-span-2 px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              value={customStashMass}
                              onChange={(e) => setCustomStashMass(e.target.value)}
                              placeholder="kg"
                              className="sm:col-span-2 px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <div className="col-span-2 sm:col-span-2 flex gap-1">
                              <button
                                type="submit"
                                disabled={stashBusy}
                                className="flex-1 px-2 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                disabled={stashBusy}
                                onClick={handleSplitCustomStashDraft}
                                title="Split the cost across party members"
                                className="px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] cursor-pointer disabled:opacity-40 inline-flex items-center gap-0.5 shrink-0"
                              >
                                <Split className="w-3 h-3" />
                                <span>Split</span>
                              </button>
                            </div>
                            <input
                              type="text"
                              value={customStashNotes}
                              onChange={(e) => setCustomStashNotes(e.target.value)}
                              placeholder="Notes / stats (optional)"
                              className="col-span-2 sm:col-span-12 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                          </form>
                        )}

                        {stashAddMode === 'build' && (
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={selectedBuildId || equipBuilds[0]?.id || ''}
                              onChange={(e) => setSelectedBuildId(e.target.value)}
                              className="flex-1 min-w-[200px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            >
                              {equipBuilds.length === 0 ? (
                                <option value="">No saved Forge equipment builds</option>
                              ) : (
                                equipBuilds.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.name} ({b.category} · {b.summary.costCr} Cr)
                                  </option>
                                ))
                              )}
                            </select>
                            <button
                              type="button"
                              disabled={stashBusy || equipBuilds.length === 0}
                              onClick={() => void handleAddBuildToStash()}
                              className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                            >
                              Add Build to Stash
                            </button>
                            <button
                              type="button"
                              disabled={stashBusy || equipBuilds.length === 0}
                              onClick={handleSplitForgeBuild}
                              className="px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
                            >
                              <Split className="w-3.5 h-3.5" />
                              <span>Split Bill</span>
                            </button>
                          </div>
                        )}

                        {stashAddMode === 'core' && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={coreSearch}
                              onChange={(e) => setCoreSearch(e.target.value)}
                              placeholder="Search CORPS Core Book items…"
                              className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {filteredCoreItems.map((ci) => (
                                <div
                                  key={ci.id}
                                  className="px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] flex items-center justify-between gap-2"
                                >
                                  <button
                                    type="button"
                                    disabled={stashBusy}
                                    onClick={() => void handleAddCoreItemToStash(ci.id)}
                                    title="Add free to Party Stash"
                                    className="flex-1 min-w-0 text-left cursor-pointer flex items-center justify-between gap-2"
                                  >
                                    <span className="truncate font-medium">{ci.name}</span>
                                    <span className="font-mono-num text-[10px] text-[var(--ink-muted)] shrink-0">
                                      {ci.costCr} Cr
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={stashBusy}
                                    onClick={() => handleSplitCoreItem(ci.id)}
                                    title="Buy & split cost across party members"
                                    className="px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer shrink-0 inline-flex items-center gap-0.5"
                                  >
                                    <Split className="w-2.5 h-2.5" />
                                    <span>Split</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {stashAddMode === 'deposit' && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                              <select
                                value={depositEquipId || activeCharacter.equipment[0]?.id || ''}
                                onChange={(e) => setDepositEquipId(e.target.value)}
                                className="flex-1 min-w-[200px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                              >
                                {activeCharacter.equipment.length === 0 ? (
                                  <option value="">No items on active sheet</option>
                                ) : (
                                  activeCharacter.equipment.map((eq) => (
                                    <option key={eq.id} value={eq.id}>
                                      {eq.name} ({eq.massKg} kg)
                                    </option>
                                  ))
                                )}
                              </select>
                              <button
                                type="button"
                                disabled={stashBusy || activeCharacter.equipment.length === 0}
                                onClick={() => void handleDepositFromCharacter()}
                                className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                              >
                                Deposit to Stash
                              </button>
                            </div>
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={removeFromCharOnDeposit}
                                onChange={(e) => setRemoveFromCharOnDeposit(e.target.checked)}
                              />
                              <span>Remove from {activeCharacter.name || 'active sheet'} when depositing</span>
                            </label>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Stash Items List */}
                    {partyStash.length === 0 ? (
                      <p className="text-center text-[var(--ink-muted)] py-6 border border-dashed border-[var(--border-line)]">
                        Party Stash is empty. Add loot above and any member can claim it directly onto their sheet.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {partyStash.map((st) => (
                          <div
                            key={st.id}
                            className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[var(--ink-main)]">
                                {st.name}{' '}
                                <span className="font-mono-num text-[var(--accent)]">×{st.qty}</span>
                              </div>
                              <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                {st.unitMassKg} kg · {st.unitCostCr.toLocaleString()} Cr ea · Added by{' '}
                                {st.addedByName}
                                {st.notes ? ` · ${st.notes}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleClaimStashItem(st, 1)}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer"
                              >
                                Claim {st.qty > 1 ? '1' : ''} → Sheet
                              </button>
                              {st.qty > 1 && (
                                <button
                                  type="button"
                                  onClick={() => void handleClaimStashItem(st, st.qty)}
                                  className="px-2 py-1 text-[11px] border border-[var(--ok)] text-[var(--ok)] cursor-pointer"
                                >
                                  All ({st.qty})
                                </button>
                              )}
                              {user && (
                                <button
                                  type="button"
                                  onClick={() => void deletePartyStashItem(partyMeta.id, st.id)}
                                  title="Delete from stash"
                                  className="p-1 border border-[var(--border-line)] text-[var(--danger)] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: SPLIT-COST PURCHASING */}
                {partyTab === 'split' && (
                  <PartySplitPurchasePanel
                    user={user}
                    partyMeta={partyMeta}
                    members={parsedPartyMembers}
                    allBuilds={allBuilds}
                    splitPurchases={partySplitPurchases}
                    activeCharacter={activeCharacter}
                    activeCharRecordId={activeCharRecordId}
                    prefillDraft={splitBillPrefill}
                    onClearPrefillDraft={() => setSplitBillPrefill(null)}
                    onApplyJournalEntry={(entry) => onApplyJournalEntry?.(entry)}
                    onDeliverItemToActiveCharacter={onClaimItemToActiveCharacter}
                    onLogActivity={(summary, detail) => onLogActivity?.('purchase', summary, detail)}
                    onNotify={onNotify}
                  />
                )}
              </>
            )}
          </div>
        ) : activeCharShareCode ? (
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 space-y-3">
            {charShareError && (
              <div className="border border-[var(--danger)] bg-[var(--danger)]/10 p-3 text-[var(--danger)]">
                {charShareError}
              </div>
            )}

            {charShareMeta && (
              <>
                <div className="pb-2.5 border-b border-[var(--border-line)] flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-[var(--ink-main)]">
                        {charShareMeta.title}
                      </h2>
                      <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]">
                        {charShareMeta.id}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      Shared by {charShareMeta.ownerName} · {charShareItems.length} Live Dossier
                      {charShareItems.length === 1 ? '' : 's'}
                    </div>
                    {charShareMeta.description && (
                      <p className="text-[11px] text-[var(--ink-muted)] mt-1">
                        {charShareMeta.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyLink(buildCharShareUrl(charShareMeta.id), 'char-url')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
                    >
                      {copiedCode === 'char-url' ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                      <span>{copiedCode === 'char-url' ? 'Copied Link' : 'Copy Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onSaveSubscription({
                          kind: 'character_share',
                          code: charShareMeta.id,
                          title: charShareMeta.title,
                          ownerName: charShareMeta.ownerName,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] cursor-pointer"
                    >
                      {isCharSharePinned ? (
                        <BookmarkCheck className="w-3 h-3 text-[var(--ok)]" />
                      ) : (
                        <Bookmark className="w-3 h-3" />
                      )}
                      <span>{isCharSharePinned ? 'Saved Bookmark' : 'Save Bookmark'}</span>
                    </button>
                  </div>
                </div>

                {charShareItems.length === 0 ? (
                  <p className="text-center text-[var(--ink-muted)] py-6 border border-dashed border-[var(--border-line)]">
                    No characters are currently mirrored in this share.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {charShareItems.map((snap) => {
                      const ch = parseSharedCharacterPayload(snap);
                      const d = calcCharacter(ch);
                      return (
                        <div
                          key={snap.id}
                          className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex items-start justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-12 h-12 border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0 overflow-hidden flex items-center justify-center">
                              <CharacterPortrait
                                character={ch}
                                cloudScope={{
                                  kind: 'char_share',
                                  shareCode: charShareMeta.id,
                                  uid: snap.ownerId,
                                  charId: snap.id,
                                }}
                                fallbackScope={
                                  user?.uid && user.uid === snap.ownerId
                                    ? { kind: 'user', uid: user.uid, charId: snap.id }
                                    : undefined
                                }
                                alt={snap.name}
                                className="w-full h-full object-contain bg-[var(--bg-well)]"
                                fallback={<Users className="w-4 h-4 text-[var(--ink-muted)]" />}
                              />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="font-bold text-[var(--ink-main)] truncate">{snap.name}</div>
                              <div className="text-[11px] text-[var(--ink-muted)] truncate">
                                {snap.occupation || 'Operative'} · Folder: {snap.folder}
                              </div>
                              <div className="font-mono-num text-[10px] text-[var(--ink-main)]">
                                HLT {d.currentHlt}/{ch.attrs.HLT} · Dodge {d.plusDodge} · Skills{' '}
                                {ch.skills.length}
                              </div>
                              <PresenceStatusBadge
                                charId={snap.id}
                                ownerId={snap.ownerId}
                                privacy={snap.presencePrivacy}
                                presence={charSharePresence}
                                nowMs={nowTick}
                              />
                            </div>
                          </div>
                          <div className="flex flex-col gap-1 shrink-0">
                            {(onOpenInLiveTab || (user?.uid === snap.ownerId && onOpenOwnCharacter)) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (user?.uid === snap.ownerId && onOpenOwnCharacter) {
                                    onOpenOwnCharacter(snap.id, ch);
                                  } else if (onOpenInLiveTab) {
                                    onOpenInLiveTab('char_share', charShareMeta.id, snap, charSharePresence);
                                  }
                                }}
                                title={
                                  user?.uid === snap.ownerId
                                    ? 'Open your own character in an editable Character Sheet Tab'
                                    : 'Open this shared operative as a live-updating read-only Character Tab'
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                              >
                                <FolderOpen className="w-3 h-3" />{' '}
                                {user?.uid === snap.ownerId ? 'Edit Tab' : 'Open Tab'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setViewingSource('share');
                                setViewingCharId(snap.id);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              <Eye className="w-3 h-3" /> Inspect
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
            <Users className="w-8 h-8 mx-auto text-[var(--accent)] opacity-80" />
            <h2 className="text-base font-bold text-[var(--ink-main)]">
              Real-Time Parties &amp; Live Character Sharing
            </h2>
            <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto leading-relaxed">
              Create a campaign Party to share a live roster, compare who has the best skill for any
              CORPS test, and collaborate on a Party Stash &amp; Credits pool — or paste any Party or
              Character Share code on the left to open and pin it to your account.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="px-3.5 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
              >
                Create a Party
              </button>
              <button
                type="button"
                onClick={onOpenShareCharacterModal}
                className="px-3.5 py-2 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] cursor-pointer"
              >
                Share My Character / Folder
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Read-Only Character Sheet Modal */}
      <LiveCharacterViewerModal
        snapshot={viewingSnapshot}
        presence={viewingSource === 'party' ? partyPresence : charSharePresence}
        cloudScope={
          viewingSnapshot
            ? viewingSource === 'party' && partyMeta
              ? {
                  kind: 'party_member',
                  partyCode: partyMeta.id,
                  uid: viewingSnapshot.ownerId,
                  charId: viewingSnapshot.id,
                }
              : viewingSource === 'share' && charShareMeta
                ? {
                    kind: 'char_share',
                    shareCode: charShareMeta.id,
                    uid: viewingSnapshot.ownerId,
                    charId: viewingSnapshot.id,
                  }
                : null
            : null
        }
        fallbackScope={
          viewingSnapshot && user?.uid && viewingSnapshot.ownerId === user.uid
            ? { kind: 'user', uid: user.uid, charId: viewingSnapshot.id }
            : null
        }
        onClose={() => setViewingCharId(null)}
      />

      {/* Carry Teammate / Teammate Gear Modal */}
      {partyMeta && (
        <PartyCarryManagerModal
          open={Boolean(carryTargetMember)}
          partyCode={partyMeta.id}
          user={user}
          carrier={myCarrierMember}
          target={carryTargetMember}
          existingCarry={
            myCarrierMember && carryTargetMember
              ? partyCarries.find(
                  (c) =>
                    c.carrierCharId === myCarrierMember.snap.id &&
                    c.targetCharId === carryTargetMember.snap.id
                ) || null
              : null
          }
          otherCarriesByMe={
            myCarrierMember
              ? partyCarries.filter((c) => c.carrierCharId === myCarrierMember.snap.id)
              : []
          }
          onClose={() => setCarryTargetCharId(null)}
          onNotify={onNotify}
        />
      )}

      {/* Medical / First Aid Teammate Modal */}
      {partyMeta && (
        <PartyMedicalAidModal
          open={Boolean(medicalTargetMember)}
          partyCode={partyMeta.id}
          user={user}
          medic={myCarrierMember}
          target={medicalTargetMember}
          onClose={() => setMedicalTargetCharId(null)}
          onNotify={onNotify}
        />
      )}

      {/* Copy Full Party Export Modal (Discord / Ledger / All Sheets / Debug JSON) */}
      {partyMeta && exportModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Copy Party Export"
          {...backdropDismissProps(() => setExportModalOpen(false))}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-[var(--accent)]" />
                  <span>Copy Party Export — {partyMeta.name}</span>
                </h3>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Export combined party stats, wealth/equipment ledger, all character sheets, or Debug JSON
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="p-1 border border-[var(--border-line)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {PARTY_EXPORT_OPTS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExportMode(opt.id)}
                    className={`text-left px-2.5 py-2 border cursor-pointer ${
                      exportMode === opt.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--ink-main)]">{opt.label}</div>
                    <div className="text-[10px] text-[var(--ink-muted)]">{opt.desc}</div>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                  {partyExportText.length.toLocaleString()} chars
                  {partyExportChunks.length > 1
                    ? ` · Splits cleanly into ${partyExportChunks.length} Discord messages (≤1,950 chars)`
                    : ''}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      copyLink(partyExportText, 'party-export-all');
                      onNotify('Copied full Party export to clipboard!');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                  >
                    {copiedCode === 'party-export-all' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode === 'party-export-all' ? 'Copied All!' : 'Copy All'}</span>
                  </button>
                  {partyExportChunks.length > 1 &&
                    partyExportChunks.map((chunk, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          copyLink(chunk, `party-export-p${idx}`);
                          onNotify(`Copied Discord Part ${idx + 1}/${partyExportChunks.length}!`);
                        }}
                        className="px-2 py-1.5 text-[11px] font-mono-num border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
                      >
                        {copiedCode === `party-export-p${idx}` ? `✓ Part ${idx + 1}` : `Part ${idx + 1}`}
                      </button>
                    ))}
                </div>
              </div>

              <textarea
                readOnly
                value={partyExportText}
                rows={14}
                className="w-full flex-1 min-h-[240px] p-2.5 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] resize-y"
              />
            </div>
          </div>
        </div>
      )}

      {/* Leave Party / Unlink Character Safeguard Modal */}
      {partyMeta && (
        <LeavePartySafeguardModal
          open={Boolean(leavePrompt)}
          partyName={partyMeta.name}
          actionLabel={
            leavePrompt?.mode === 'unlink_char'
              ? `Unlink ${leavePrompt.charName || 'Character'}`
              : 'Leave Party'
          }
          borrowedItems={
            leavePrompt?.mode === 'unlink_char' && leavePrompt.charId
              ? myBorrowedItemsInParty.filter((b) => {
                  const cr = partyCarries.find((c) => c.id === b.carryId);
                  return cr?.carrierCharId === leavePrompt.charId;
                })
              : myBorrowedItemsInParty
          }
          onCancel={() => setLeavePrompt(null)}
          onConfirmLeave={async (itemsToCopy) => {
            if (!user || !partyMeta) return;
            try {
              if (itemsToCopy.length > 0 && onCopyBorrowedItemsPermanently) {
                await onCopyBorrowedItemsPermanently(itemsToCopy);
              }
              if (leavePrompt?.mode === 'unlink_char' && leavePrompt.charId) {
                await cleanupPartyCarriesForUser(partyMeta.id, user.uid, leavePrompt.charId);
                await unlinkCharacterFromParty(partyMeta.id, leavePrompt.charId);
                onNotify(
                  `Unlinked "${leavePrompt.charName || 'Character'}" and reset all teammate carry weights.`
                );
              } else {
                await cleanupPartyCarriesForUser(partyMeta.id, user.uid);
                const myLinked = partyMembers.filter((m) => m.ownerId === user.uid);
                for (const m of myLinked) {
                  await unlinkCharacterFromParty(partyMeta.id, m.id).catch(() => {});
                }
                await leavePartyParticipant(partyMeta.id, user.uid).catch(() => {});
                const sub = subscriptions.find(
                  (s) => s.kind === 'party' && s.code === partyMeta.id
                );
                if (sub) {
                  await onRemoveSubscription(sub.id).catch(() => {});
                }
                onSelectPartyCode(null);
                onNotify(`Left Party "${partyMeta.name}". All temporary carries were cleared.`);
              }
            } finally {
              setLeavePrompt(null);
            }
          }}
        />
      )}
      <UserProfilePopoverModal
        target={profileTarget}
        currentUid={user?.uid || null}
        currentDisplayName={
          myProfile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Player'
        }
        friendRequests={friendRequests}
        partyCode={partyMeta?.id || activePartyCode}
        partyMembers={partyMembers}
        onClose={() => setProfileTarget(null)}
        onOpenDm={onOpenDmWithUser}
        onOpenMemberSheet={(snap) => {
          const ch = parseSharedCharacterPayload(snap);
          if (user?.uid === snap.ownerId && onOpenOwnCharacter) {
            onOpenOwnCharacter(snap.id, ch);
          } else if (onOpenInLiveTab && partyMeta) {
            onOpenInLiveTab('party', partyMeta.id, snap, partyPresence);
          } else {
            setViewingSource('party');
            setViewingCharId(snap.id);
          }
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
