import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  BookmarkCheck,
  Check,
  Coins,
  Copy,
  Eye,
  FolderOpen,
  Link2,
  Package,
  Plus,
  Search,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CHAR_ATTR_KEYS,
  CharAttrKey,
  CharEquipmentItem,
  CorpsCharacter,
  calcCharacter,
  corpsRollTarget,
  savedBuildToEquipment,
} from '../engine/characterMath';
import { CORPS_SKILL_CATALOG } from '../data/corpsSkills';
import { CORPS_CORE_ITEMS, coreItemToEquipment } from '../data/corpsCoreItems';
import {
  CharShareCollection,
  LivePresenceEntry,
  PartyCollection,
  PartyStashItem,
  SavedBuild,
  SavedCharacterRecord,
  SavedSubscription,
  SharedCharacterSnapshot,
  addPartyStashItem,
  buildCharShareUrl,
  buildPartyUrl,
  claimPartyStashItem,
  createParty,
  deleteParty,
  deletePartyStashItem,
  linkCharacterToParty,
  makeSafeId,
  normalizeCharShareCode,
  normalizePartyCode,
  subscribeToCharShare,
  subscribeToParty,
  unlinkCharacterFromParty,
  updatePartyCredits,
} from '../lib/storage';
import {
  LiveCharacterViewerModal,
  PresenceStatusBadge,
  getCharacterPortraitSrc,
  parseSharedCharacterPayload,
} from './LiveCharacterViewerModal';

interface PartyAndSharesPanelProps {
  user: User | null;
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
  onDepositItemFromActiveCharacter: (itemId: string, qtyToRemove: number) => void;
  onOpenShareCharacterModal: () => void;
  onOpenInLiveTab?: (
    sourceType: 'char_share' | 'party',
    code: string,
    snap: SharedCharacterSnapshot,
    presence: LivePresenceEntry[]
  ) => void;
  onSignIn: () => Promise<void>;
  onNotify: (msg: string) => void;
}

interface SkillCandidateOption {
  key: string;
  label: string;
  kind: 'attr' | 'primary' | 'secondary' | 'tertiary';
  attr: CharAttrKey;
  primaryName?: string;
  secondaryName?: string;
  tertiaryName?: string;
}

function buildSkillFinderCatalog(): SkillCandidateOption[] {
  const out: SkillCandidateOption[] = [];
  for (const attr of CHAR_ATTR_KEYS) {
    out.push({
      key: `attr:${attr}`,
      label: `${attr} (Attribute Check)`,
      kind: 'attr',
      attr,
    });
  }
  for (const sk of CORPS_SKILL_CATALOG) {
    out.push({
      key: `pri:${sk.name}`,
      label: `${sk.name} (${sk.attr})`,
      kind: 'primary',
      attr: sk.attr,
      primaryName: sk.name,
    });
    for (const sec of sk.secondary || []) {
      out.push({
        key: `sec:${sk.name}:${sec.name}`,
        label: `${sec.name} — ${sk.name} (${sk.attr})`,
        kind: 'secondary',
        attr: sk.attr,
        primaryName: sk.name,
        secondaryName: sec.name,
      });
      for (const ter of sec.tertiary || []) {
        out.push({
          key: `ter:${sk.name}:${sec.name}:${ter.name}`,
          label: `${ter.name} — ${sk.name} → ${sec.name} (${sk.attr})`,
          kind: 'tertiary',
          attr: sk.attr,
          primaryName: sk.name,
          secondaryName: sec.name,
          tertiaryName: ter.name,
        });
      }
    }
  }
  return out;
}

const ALL_SKILL_CANDIDATES = buildSkillFinderCatalog();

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
  factorPenalties: boolean
): PartySkillEval {
  const derived = calcCharacter(ch);
  const q = queryText.trim().toLowerCase();
  const penalty = factorPenalties
    ? derived.exertionPenalty + (ch.hitLocs.wholeBody?.imp || 0)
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

  // Determine governing attribute from CORPS_SKILL_CATALOG if query matches a catalog entry
  const catalogMatch = ALL_SKILL_CANDIDATES.find(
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
  onDepositItemFromActiveCharacter,
  onOpenShareCharacterModal,
  onOpenInLiveTab,
  onSignIn,
  onNotify,
}) => {
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Player';
  const cloudChars = useMemo(
    () => savedCharacters.filter((c) => c.storage === 'cloud'),
    [savedCharacters]
  );

  // Join / Create controls
  const [joinInput, setJoinInput] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyDesc, setNewPartyDesc] = useState('');
  const [newPartyCredits, setNewPartyCredits] = useState('0');
  const [creatingParty, setCreatingParty] = useState(false);

  // Live Party subscription state
  const [partyMeta, setPartyMeta] = useState<PartyCollection | null>(null);
  const [partyMembers, setPartyMembers] = useState<SharedCharacterSnapshot[]>([]);
  const [partyStash, setPartyStash] = useState<PartyStashItem[]>([]);
  const [partyPresence, setPartyPresence] = useState<LivePresenceEntry[]>([]);
  const [partyError, setPartyError] = useState<string | null>(null);
  const [partyTab, setPartyTab] = useState<'roster' | 'finder' | 'stash'>('roster');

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

  // Skill Finder state
  const [skillQuery, setSkillQuery] = useState('Investigative Research');
  const [taskDifficulty, setTaskDifficulty] = useState<number>(6);
  const [factorPenalties, setFactorPenalties] = useState<boolean>(true);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);

  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmDeleteParty, setConfirmDeleteParty] = useState(false);

  // Periodic tick every 15s to refresh stale presence filter (>60s)
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to Active Party
  useEffect(() => {
    if (!activePartyCode) {
      setPartyMeta(null);
      setPartyMembers([]);
      setPartyStash([]);
      setPartyPresence([]);
      setPartyError(null);
      return;
    }
    setPartyError(null);
    return subscribeToParty(
      activePartyCode,
      (meta) => setPartyMeta(meta),
      (members) => setPartyMembers(members),
      (stash) => setPartyStash(stash),
      (pres) => setPartyPresence(pres),
      (err) => setPartyError(err)
    );
  }, [activePartyCode]);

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

  const parsedPartyMembers = useMemo(
    () => partyMembers.map((m) => ({ snap: m, ch: parseSharedCharacterPayload(m) })),
    [partyMembers]
  );

  // Skill Finder evaluation
  const skillRankings = useMemo(() => {
    if (!parsedPartyMembers.length) return [];
    const evals = parsedPartyMembers.map(({ snap, ch }) =>
      evaluateCharacterForSkillQuery(snap, ch, skillQuery, taskDifficulty, factorPenalties)
    );
    return evals.sort((a, b) => {
      if (b.effectiveLevel !== a.effectiveLevel) return b.effectiveLevel - a.effectiveLevel;
      if (b.odds.oddsPct !== a.odds.oddsPct) return b.odds.oddsPct - a.odds.oddsPct;
      return a.member.name.localeCompare(b.member.name);
    });
  }, [parsedPartyMembers, skillQuery, taskDifficulty, factorPenalties]);

  const skillSuggestions = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    if (!q) return ALL_SKILL_CANDIDATES.slice(0, 14);
    return ALL_SKILL_CANDIDATES.filter((c) => c.label.toLowerCase().includes(q)).slice(0, 14);
  }, [skillQuery]);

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
    } catch {
      // ignore invalid format error here — subscriber shows error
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
    const b = allBuilds.find((x) => x.id === (selectedBuildId || allBuilds[0]?.id));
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

  const copyLink = (text: string, key: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedCode(key);
      window.setTimeout(() => setCopiedCode(null), 2000);
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      {/* LEFT SIDEBAR: Join, Create, Saved Bookmarks & My Parties/Shares */}
      <div className="lg:col-span-4 space-y-3">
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
                  type="number"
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
      <div className="lg:col-span-8 space-y-3">
        {activePartyCode ? (
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 space-y-3">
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
                      Host: {partyMeta.ownerName} · {partyMembers.length} Operative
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

                {/* Party Internal Sub-Tabs */}
                <div className="flex flex-wrap border border-[var(--border-line)] bg-[var(--bg-well)]">
                  {(
                    [
                      ['roster', `Party Roster (${partyMembers.length})`, Users],
                      ['finder', 'Best Skill Finder', Award],
                      ['stash', `Party Stash (${partyStash.length}) & Cr`, Package],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPartyTab(id)}
                      className={`flex-1 min-w-[140px] py-2 px-3 text-xs font-medium flex items-center justify-center gap-1.5 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                        partyTab === id
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {/* TAB 1: PARTY ROSTER */}
                {partyTab === 'roster' && (
                  <div className="space-y-3">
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
                        No characters linked to this Party yet. Link a Cloud character above to collaborate live!
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {parsedPartyMembers.map(({ snap, ch }) => {
                          const d = calcCharacter(ch);
                          const portrait = getCharacterPortraitSrc(ch);
                          const bleeders = (ch.bleedingWounds || []).filter((w) => w.status === 'bleeding').length;
                          const canUnlink =
                            user && (user.uid === snap.ownerId || user.uid === partyMeta.ownerId);
                          return (
                            <div
                              key={snap.id}
                              className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex items-start justify-between gap-2.5"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div className="w-12 h-12 border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0 overflow-hidden flex items-center justify-center">
                                  {portrait ? (
                                    <img
                                      src={portrait}
                                      alt={snap.name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Users className="w-4 h-4 text-[var(--ink-muted)]" />
                                  )}
                                </div>
                                <div className="min-w-0 space-y-1">
                                  <div className="font-bold text-[var(--ink-main)] truncate">
                                    {snap.name}
                                  </div>
                                  <div className="text-[11px] text-[var(--ink-muted)] truncate">
                                    {snap.occupation || 'Operative'} · {snap.ownerName}
                                  </div>
                                  <div className="font-mono-num text-[10px] text-[var(--ink-main)] flex flex-wrap gap-1.5">
                                    <span>HLT {d.currentHlt}/{ch.attrs.HLT}</span>
                                    <span>Exert {ch.exertionUsed}</span>
                                    <span>Dodge {d.plusDodge}</span>
                                    {bleeders > 0 && (
                                      <span className="text-[var(--danger)] font-bold">
                                        {bleeders} Bleed!
                                      </span>
                                    )}
                                  </div>
                                  <PresenceStatusBadge
                                    charId={snap.id}
                                    ownerId={snap.ownerId}
                                    privacy={snap.presencePrivacy}
                                    presence={partyPresence}
                                    nowMs={nowTick}
                                  />
                                </div>
                              </div>

                              <div className="flex flex-col gap-1 shrink-0">
                                {onOpenInLiveTab && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenInLiveTab('party', partyMeta.id, snap, partyPresence)
                                    }
                                    title="Open this operative as a live-updating read-only Character Tab"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                                  >
                                    <FolderOpen className="w-3 h-3" /> Open Tab
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewingSource('party');
                                    setViewingCharId(snap.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent-sec)] text-white cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" /> Quick View
                                </button>
                                {canUnlink && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void unlinkCharacterFromParty(partyMeta.id, snap.id).then(() =>
                                        onNotify(`Unlinked "${snap.name}" from Party.`)
                                      )
                                    }
                                    className="px-2 py-1 text-[10px] border border-[var(--border-line)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                                  >
                                    Unlink
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: WHO HAS THE BEST SKILL FOR X TEST? */}
                {partyTab === 'finder' && (
                  <div className="space-y-3">
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                        Who Has the Best Skill for X Test? (Live Party Finder)
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-8 relative">
                          <label className="block text-[10px] text-[var(--ink-muted)] mb-0.5">
                            Skill, Sub-Skill, or Attribute (STR / AGL / AWR / WIL / HLT / POW)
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
                              placeholder="e.g. Streetwise, Firearms, First Aid, AWR…"
                              className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                          </div>
                          {showSuggestions && skillSuggestions.length > 0 && (
                            <div className="absolute z-20 left-0 right-0 mt-0.5 max-h-52 overflow-y-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg">
                              {skillSuggestions.map((cand) => (
                                <button
                                  key={cand.key}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    setSkillQuery(
                                      cand.tertiaryName ||
                                        cand.secondaryName ||
                                        cand.primaryName ||
                                        cand.attr
                                    );
                                    setShowSuggestions(false);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-[var(--accent-soft)] border-b border-[var(--border-line)]/40 cursor-pointer flex items-center justify-between gap-2"
                                >
                                  <span className="truncate">{cand.label}</span>
                                  <span className="text-[10px] font-mono-num uppercase text-[var(--ink-muted)]">
                                    {cand.kind}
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
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={taskDifficulty}
                            onChange={(e) =>
                              setTaskDifficulty(Math.max(0, Math.min(20, Math.round(Number(e.target.value) || 0))))
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                          />
                        </div>
                      </div>

                      {/* Quick-pick chips */}
                      <div className="flex flex-wrap gap-1">
                        {[
                          'AWR',
                          'STR',
                          'AGL',
                          'WIL',
                          'First Aid',
                          'Stealth',
                          'Streetwise',
                          'Small Arms',
                          'Electronics',
                          'Driving',
                        ].map((preset) => (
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

                {/* TAB 3: PARTY STASH & CREDITS POOL */}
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
                            type="number"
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
                              ['build', `From Forge (${allBuilds.length})`],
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
                              type="number"
                              min={1}
                              value={customStashQty}
                              onChange={(e) => setCustomStashQty(e.target.value)}
                              placeholder="Qty"
                              className="sm:col-span-2 px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <input
                              type="number"
                              min={0}
                              value={customStashCost}
                              onChange={(e) => setCustomStashCost(e.target.value)}
                              placeholder="Cr"
                              className="sm:col-span-2 px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <input
                              type="number"
                              min={0}
                              step="0.1"
                              value={customStashMass}
                              onChange={(e) => setCustomStashMass(e.target.value)}
                              placeholder="kg"
                              className="sm:col-span-2 px-2 py-1 text-xs font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                            <button
                              type="submit"
                              disabled={stashBusy}
                              className="col-span-2 sm:col-span-2 px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                            >
                              Add
                            </button>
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
                              value={selectedBuildId || allBuilds[0]?.id || ''}
                              onChange={(e) => setSelectedBuildId(e.target.value)}
                              className="flex-1 min-w-[200px] px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            >
                              {allBuilds.length === 0 ? (
                                <option value="">No saved Forge builds</option>
                              ) : (
                                allBuilds.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.name} ({b.category} · {b.summary.costCr} Cr)
                                  </option>
                                ))
                              )}
                            </select>
                            <button
                              type="button"
                              disabled={stashBusy || allBuilds.length === 0}
                              onClick={() => void handleAddBuildToStash()}
                              className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                            >
                              Add Build to Stash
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
                                <button
                                  key={ci.id}
                                  type="button"
                                  disabled={stashBusy}
                                  onClick={() => void handleAddCoreItemToStash(ci.id)}
                                  className="text-left px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer flex items-center justify-between gap-2"
                                >
                                  <span className="truncate font-medium">{ci.name}</span>
                                  <span className="font-mono-num text-[10px] text-[var(--ink-muted)] shrink-0">
                                    {ci.costCr} Cr
                                  </span>
                                </button>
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
                      const portrait = getCharacterPortraitSrc(ch);
                      return (
                        <div
                          key={snap.id}
                          className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex items-start justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-12 h-12 border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0 overflow-hidden flex items-center justify-center">
                              {portrait ? (
                                <img src={portrait} alt={snap.name} className="w-full h-full object-cover" />
                              ) : (
                                <Users className="w-4 h-4 text-[var(--ink-muted)]" />
                              )}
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
                            {onOpenInLiveTab && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenInLiveTab('char_share', charShareMeta.id, snap, charSharePresence)
                                }
                                title="Open this shared operative as a live-updating read-only Character Tab"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                              >
                                <FolderOpen className="w-3 h-3" /> Open Tab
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
        onClose={() => setViewingCharId(null)}
      />
    </div>
  );
};
