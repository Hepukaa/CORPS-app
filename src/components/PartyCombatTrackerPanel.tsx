import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ChevronRight,
  Clock,
  Crosshair,
  Dices,
  Droplets,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  User as UserIcon,
  Users,
  Zap,
} from 'lucide-react';
import {
  NpcEncounterEntry,
  PartyCombatTrackerState,
  PartyCombatant,
  SharedCharacterSnapshot,
  addPartyActivityLog,
  makeSafeId,
  savePartyCombatState,
} from '../lib/storage';
import {
  CORPS_ARC_MODS,
  CORPS_CONDITION_PRESETS,
  CORPS_STANCE_META,
  CorpsActionLimbCategory,
  CorpsActiveDefenseEntry,
  CorpsCombatArc,
  CorpsCombatCondition,
  CorpsCombatDefenseMode,
  CorpsCombatScope,
  CorpsCombatSkillOption,
  CorpsCombatStance,
  CorpsCombatStatus,
  CorpsCombatWeaponDefense,
  CorpsConditionKind,
  CorpsLimbChoice,
  CorpsLocImpKey,
  accumulateCorpsSeverity,
  advanceCorpsSegmentOrRound,
  computeActiveDefenseBonus,
  computeAimBonus,
  computeCombatantDefenses,
  computeCorpsInitiative,
  computeCorpsStunDifficulty,
  computeGatheringKiCap,
  computeLimbImpairment,
  computeMultiActionDiffPenalty,
  computeOffHandPenalty,
  createDefaultCombatant,
  endCorpsCombatTurn,
  evaluateCorpsCheck,
  filterCombatSessionForViewer,
  formatCombatClock,
  getActiveSegmentActors,
  getAvailableLimbsForAction,
  getCorpsCalledShotMod,
  isOffHandLimb,
  recordCombatantAction,
  resolveBlockParryOutcome,
  rollCorpsHitLocation,
  shouldPromptHurtLimb,
  sortCorpsCombatants,
  startCorpsCombatRound,
  syncLegacyDefenseSummary,
} from '../engine/corpsCombatEngine';
import {
  CorpsCharacter,
  calcCharacter,
  computeItemTotalDv,
  parseWeaponAttackModes,
  resolveItemReadiness,
} from '../engine/characterMath';
import { parseSharedCharacterPayload } from './LiveCharacterViewerModal';
import { computeMemberDamageSummary } from './PartyCollaborationPanels';
import { SearchableSelect, SearchableSelectOption } from './SearchableSelect';

export interface PartyCombatTrackerPanelProps {
  user: User | null;
  activePartyCode: string | null;
  partyOwnerUid?: string | null;
  partyMembers: SharedCharacterSnapshot[];
  partyCombatState: PartyCombatTrackerState | null;
  encounterNpcs: NpcEncounterEntry[];
  /** When embedded inside a Character Sheet's Combat tab */
  mode?: 'party' | 'sheet';
  sheetCharacter?: CorpsCharacter;
  sheetCharacterId?: string | null;
  onUpdateSheetCharacter?: (updater: (prev: CorpsCharacter) => CorpsCharacter) => void;
  /** Optional callback whenever combat rounds advance by N seconds (ticks Recovery / Party Clock) */
  onAdvanceCombatClockSeconds?: (seconds: number, summary: string) => void;
  onNotify: (msg: string) => void;
}

const ROLE_BADGE: Record<PartyCombatant['role'], string> = {
  pc: 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  ally: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  enemy: 'border-red-500/50 bg-red-500/15 text-red-700 dark:text-red-300',
  npc: 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300',
};

const STATUS_BADGE: Record<CorpsCombatStatus, string> = {
  active: 'border-emerald-600/40 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300',
  stunned: 'border-amber-500/60 bg-amber-500/20 text-amber-800 dark:text-amber-200',
  unconscious: 'border-purple-600/60 bg-purple-600/20 text-purple-800 dark:text-purple-200',
  down: 'border-orange-600/60 bg-orange-600/20 text-orange-800 dark:text-orange-200',
  dead: 'border-red-700/70 bg-red-700/20 text-red-800 dark:text-red-200',
  fled: 'border-slate-500/50 bg-slate-500/15 text-slate-600 dark:text-slate-300',
};

const STATUS_OPTIONS: CorpsCombatStatus[] = ['active', 'stunned', 'unconscious', 'down', 'dead', 'fled'];
const LOCAL_COMBAT_KEY = 'corps_local_combat_tracker_v2';

function makeBlankCombatState(partyId = 'local', gmUid = ''): PartyCombatTrackerState {
  return {
    id: 'current',
    partyId,
    active: false,
    phase: 'setup',
    scope: partyId === 'local' ? 'solo' : 'all_party',
    includedCharIds: [],
    gmPrivateMode: false,
    hideEntireCombatFromPlayers: false,
    gmUid,
    round: 1,
    currentSegment: 0,
    maxSegment: 0,
    turnIndex: 0,
    elapsedSeconds: 0,
    syncClock: true,
    announceInChat: true,
    combatants: [],
    log: [],
    updatedByUid: gmUid,
    updatedByName: 'GM',
    updatedAtMs: 0,
  };
}

function loadLocalCombat(): PartyCombatTrackerState {
  try {
    const raw = localStorage.getItem(LOCAL_COMBAT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.combatants)) {
        return {
          ...makeBlankCombatState('local'),
          ...parsed,
          combatants: parsed.combatants.map((c: Partial<PartyCombatant>) =>
            createDefaultCombatant({ ...c, id: c.id || makeSafeId('cbt'), name: c.name || 'Combatant' })
          ),
        };
      }
    }
  } catch {
    // ignore
  }
  return makeBlankCombatState('local');
}

function extractCorpsSkillsForCombat(ch: CorpsCharacter): {
  skills: CorpsCombatSkillOption[];
  defaultSkill: CorpsCombatSkillOption;
  baseDefense: number;
  aglAttr: number;
  wilAttr: number;
  strAttr: number;
  armorSoak: number;
  dodgeSkill: number;
  blockSkill: number;
  martialArtsSkill: number;
  kiMax: number;
  impairmentPenalty: number;
  locImp: Partial<Record<CorpsLocImpKey, { highest: number; count: number; total: number }>>;
  handedness: 'right' | 'left' | '';
  ambidexterityOffset: number;
  painTolerance: number;
  nl: number;
  lt: number;
  bleeding: boolean;
  turnShock: boolean;
} {
  const derived = calcCharacter(ch);
  const skills: CorpsCombatSkillOption[] = [];

  // Drawn weapons paired with relevant skills & attack modes
  const drawnWeapons = (ch.equipment || []).filter(
    (it) =>
      resolveItemReadiness(it) === 'drawn' &&
      !it.dropped &&
      !it.stowedInVehicleId &&
      !it.isShield &&
      (it.dvSummary || it.slot === 'weapon_hand')
  );

  // Add all primary + secondary + tertiary skills
  for (const sk of derived.skillsComputed) {
    const name = (sk.name || '').trim();
    if (!name) continue;
    skills.push({
      name,
      level: sk.effectiveLevel,
      attr: sk.attr,
      tier: 'primary',
      isUntrainedAptitude: sk.cost <= 0 && !sk.familiarity,
    });
    for (const sec of sk.secondaryComputed || []) {
      const sName = (sec.name || '').trim();
      if (!sName) continue;
      skills.push({
        name: `${name}: ${sName}`,
        level: sec.totalLevel,
        attr: sk.attr,
        tier: 'secondary',
        parentSkill: name,
        isUntrainedAptitude: false,
      });
      for (const ter of sec.tertiaryComputed || []) {
        const tName = (ter.name || '').trim();
        if (!tName) continue;
        skills.push({
          name: `${name}: ${sName} › ${tName}`,
          level: ter.totalLevel,
          attr: sk.attr,
          tier: 'tertiary',
          parentSkill: `${name}: ${sName}`,
          isUntrainedAptitude: false,
        });
      }
    }
  }

  // Add Awareness & Agility Aptitude defaults (CORPS p. 37 & p. 42: Aptitude never auto-succeeds!)
  const awrEff = derived.effectiveAttrs.AWR ?? ch.attrs.AWR ?? 5;
  const aglEff = derived.effectiveAttrs.AGL ?? ch.attrs.AGL ?? 5;
  const wilEff = derived.effectiveAttrs.WIL ?? ch.attrs.WIL ?? 5;
  const strEff = derived.effectiveAttrs.STR ?? ch.attrs.STR ?? 5;
  const aglApt = derived.attrApt.AGL ?? Math.round(aglEff / 4);
  skills.push({
    name: 'Agility Aptitude (Move / Default)',
    level: aglApt,
    attr: 'AGL',
    tier: 'default',
    isUntrainedAptitude: true,
  });
  skills.push({
    name: 'Awareness (Alert / Paranormal)',
    level: awrEff,
    attr: 'AWR',
    tier: 'default',
    isUntrainedAptitude: true,
  });

  // Deduplicate & sort descending by level
  const dedup = new Map<string, CorpsCombatSkillOption>();
  for (const s of skills) {
    const key = s.name.toLowerCase();
    const prev = dedup.get(key);
    if (!prev || s.level > prev.level) dedup.set(key, s);
  }
  const sortedSkills = [...dedup.values()].sort((a, b) => b.level - a.level);

  // Attach drawn weapons with parsed modes (Swing/Thrust/Blunt) + weapon-inherent skill/init mods
  for (const wpn of drawnWeapons.slice(0, 4).reverse()) {
    const bestCombat =
      sortedSkills.find((s) =>
        /pistol|rifle|firearm|gun|shotgun|smg|sword|knife|blade|melee|brawl|martial|archery|bow|throw|combat/i.test(
          s.name
        )
      ) || sortedSkills[0];
    if (bestCombat) {
      const modes = parseWeaponAttackModes(wpn, derived.meleeBaseDamage);
      const primaryMode = modes[0];
      sortedSkills.unshift({
        name: `${bestCombat.name} (${wpn.name})`,
        level: bestCombat.level,
        attr: bestCombat.attr,
        tier: 'weapon',
        weaponName: wpn.name,
        weaponInitMod: primaryMode?.initMod ?? (Number(wpn.initMod) || 0),
        weaponSkillMod: primaryMode?.skillMod ?? (Number(wpn.meleeSkillMod) || 0),
        weaponAv: primaryMode?.weaponAv ?? Math.max(0, Math.round(Number(wpn.weaponAv ?? wpn.av) || 0)),
        twoHandedCapable: Boolean(primaryMode?.twoHandedCapable),
        dvSummary: computeItemTotalDv(wpn, derived).totalText || wpn.dvSummary || '',
        isUntrainedAptitude: bestCombat.isUntrainedAptitude,
      });
    }
  }

  const locImp: Partial<Record<CorpsLocImpKey, { highest: number; count: number; total: number }>> = {};
  for (const row of derived.hitLocRows) {
    const val = Math.max(0, Math.round(row.imp || 0));
    locImp[row.key as CorpsLocImpKey] = { highest: val, count: val > 0 ? 1 : 0, total: val };
  }
  const torsoArmor = derived.hitLocRows.find((r) => r.key === 'torso')?.soak ?? 0;
  const maxLocImp = derived.hitLocRows.reduce((mx, r) => Math.max(mx, r.totalSkillPenalty || 0), 0);
  const totalNl = derived.hitLocRows.reduce((s, r) => s + (r.nl || 0), 0);
  const totalLt = derived.hitLocRows.reduce((s, r) => s + (r.lt || 0), 0);
  const turnShock = derived.hitLocRows.some((r) => (r.turnShock || 0) > 0);
  const bleeding = (ch.bleedingWounds || []).some((w) => w.status === 'bleeding');

  const hasPainTolerance = (ch.advDisads || []).some((ad) => /pain\s*tolerance/i.test(ad.name || ''));
  const painTolerance = hasPainTolerance ? Math.max(1, derived.attrApt.WIL ?? Math.round(wilEff / 4)) : 0;

  const maMax = sortedSkills
    .filter((sk) => /martial|karate|kung\s*fu|judo|taekwondo|aikido|boxing|muay|ki/i.test(sk.name))
    .reduce((mx, sk) => Math.max(mx, sk.level), 0);

  return {
    skills: sortedSkills,
    defaultSkill: sortedSkills[0] || {
      name: 'Awareness',
      level: awrEff,
      attr: 'AWR',
      tier: 'default',
      isUntrainedAptitude: true,
    },
    baseDefense: derived.baseDefense,
    aglAttr: aglEff,
    wilAttr: wilEff,
    strAttr: strEff,
    armorSoak: torsoArmor,
    dodgeSkill: Math.max(0, Number(ch.dodgeLvl) || 0),
    blockSkill: Math.max(0, Number(ch.blockLvl) || 0),
    martialArtsSkill: maMax,
    kiMax: maMax > 0 ? maMax : (sortedSkills[0]?.level ?? 0),
    impairmentPenalty: maxLocImp,
    locImp,
    handedness: ch.handedness || '',
    ambidexterityOffset: derived.ambidexterityOffset,
    painTolerance,
    nl: totalNl,
    lt: totalLt,
    bleeding,
    turnShock,
  };
}

function buildCombatantFromSheet(
  ch: CorpsCharacter,
  charId: string,
  ownerUid: string,
  ownerName?: string
): PartyCombatant {
  const info = extractCorpsSkillsForCombat(ch);
  return createDefaultCombatant({
    id: makeSafeId('cbt'),
    name: ch.name || 'Operative',
    role: 'pc',
    ownerUid,
    charId,
    openingSkillName: info.defaultSkill.name,
    openingSkillLevel: info.defaultSkill.level,
    weaponInitMod: info.defaultSkill.weaponInitMod ?? 0,
    weaponSkillMod: info.defaultSkill.weaponSkillMod ?? 0,
    skillDeclared: false,
    impairmentPenalty: info.impairmentPenalty,
    locImp: info.locImp,
    handedness: info.handedness,
    ambidexterityOffset: info.ambidexterityOffset,
    painTolerance: info.painTolerance,
    baseDefense: info.baseDefense,
    aglAttr: info.aglAttr,
    wilAttr: info.wilAttr,
    strAttr: info.strAttr,
    armorSoak: info.armorSoak,
    dodgeSkill: info.dodgeSkill,
    blockSkill: info.blockSkill,
    martialArtsSkill: info.martialArtsSkill,
    gatheringKiMax: info.kiMax,
    nl: info.nl,
    lt: info.lt,
    imp: info.impairmentPenalty,
    turnShock: info.turnShock,
    bleeding: info.bleeding,
    conditions: Array.isArray(ch.combatConditions) ? ch.combatConditions : [],
    notes: ownerName ? `Player: ${ownerName}` : '',
    availableSkills: info.skills,
  });
}

export const PartyCombatTrackerPanel: React.FC<PartyCombatTrackerPanelProps> = ({
  user,
  activePartyCode,
  partyOwnerUid,
  partyMembers,
  partyCombatState,
  encounterNpcs,
  mode = 'party',
  sheetCharacter,
  sheetCharacterId,
  onUpdateSheetCharacter,
  onAdvanceCombatClockSeconds,
  onNotify,
}) => {
  // In Character Sheet mode, allow toggling between Linked Party Combat and Solo Sheet Combat
  const canUsePartyCombat = Boolean(activePartyCode && user);
  const [sheetSource, setSheetSource] = useState<'party' | 'solo'>(
    mode === 'sheet' && !canUsePartyCombat ? 'solo' : 'party'
  );
  const effectiveSource: 'party' | 'solo' =
    mode === 'sheet' ? (canUsePartyCombat ? sheetSource : 'solo') : canUsePartyCombat ? 'party' : 'solo';

  const [localState, setLocalState] = useState<PartyCombatTrackerState>(loadLocalCombat);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<PartyCombatant['role']>('enemy');
  const [newSkillName, setNewSkillName] = useState('Firearms / Melee');
  const [newSkillLvl, setNewSkillLvl] = useState(6);
  const [newWeaponInit, setNewWeaponInit] = useState(0);
  const [newHidden, setNewHidden] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showScopePicker, setShowScopePicker] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [quickCheckDiff, setQuickCheckDiff] = useState<number>(4);
  const [lastCheckBanner, setLastCheckBanner] = useState<string | null>(null);
  const [pendingRiskCheck, setPendingRiskCheck] = useState<{
    combatantId: string;
    actorName: string;
    label: string;
    baseSkill: number;
    difficulty: number;
    woundPenalty: number;
    defenseAttackPenalty: number;
    multiActionPenalty: number;
    aimBonus: number;
    miscDiffMod: number;
    gmOnly: boolean;
    autoSummary: string;
  } | null>(null);

  // Per-combatant Tactical Composer, Stun Roller & Manual Shock transient UI state
  const [composerMode, setComposerMode] = useState<'single' | 'combo'>('single');
  const [slot1Kind, setSlot1Kind] = useState<'attack' | 'block' | 'parry' | 'called_block'>('attack');
  const [slot1TargetId, setSlot1TargetId] = useState<string>('');
  const [slot1DefenseId, setSlot1DefenseId] = useState<string>('');
  const [slot1HitLoc, setSlot1HitLoc] = useState<string>('random');
  const [slot1Modus, setSlot1Modus] = useState<'swing' | 'thrust' | 'blunt'>('swing');
  const [slot1Limb, setSlot1Limb] = useState<CorpsLimbChoice>('rArm');
  const [slot1MiscDiff, setSlot1MiscDiff] = useState<number>(0);
  const [slot1Dv, setSlot1Dv] = useState<number>(4);
  const [slot1DmgClass, setSlot1DmgClass] = useState<'L' | 'C' | 'N'>('L');
  const [slot1Unarmed, setSlot1Unarmed] = useState<boolean>(false);

  const [slot2Kind, setSlot2Kind] = useState<'attack' | 'block' | 'parry' | 'called_block'>('attack');
  const [slot2TargetId, setSlot2TargetId] = useState<string>('');
  const [slot2DefenseId, setSlot2DefenseId] = useState<string>('');
  const [slot2HitLoc, setSlot2HitLoc] = useState<string>('random');
  const [slot2Modus, setSlot2Modus] = useState<'swing' | 'thrust' | 'blunt'>('swing');
  const [slot2Limb, setSlot2Limb] = useState<CorpsLimbChoice>('lArm');
  const [slot2MiscDiff, setSlot2MiscDiff] = useState<number>(0);
  const [slot2Dv, setSlot2Dv] = useState<number>(3);
  const [slot2DmgClass, setSlot2DmgClass] = useState<'L' | 'C' | 'N'>('N');
  const [slot2Unarmed, setSlot2Unarmed] = useState<boolean>(true);

  const [newDefCalledLoc, setNewDefCalledLoc] = useState<string>('torso');
  const [newDefComboFlag, setNewDefComboFlag] = useState<boolean>(false);
  const [manualShockAmt, setManualShockAmt] = useState<number>(2);
  const [stunDmgInput, setStunDmgInput] = useState<number>(2);
  const [stunLocInput, setStunLocInput] = useState<string>('torso');
  const [pendingStunResult, setPendingStunResult] = useState<{
    combatantId: string;
    combatantName: string;
    difficulty: number;
    wil: number;
    failed: boolean;
    summary: string;
  } | null>(null);

  const isGmOwner =
    effectiveSource === 'solo' ||
    !activePartyCode ||
    !partyOwnerUid ||
    (Boolean(user?.uid) && partyOwnerUid === user?.uid);

  const rawState: PartyCombatTrackerState = useMemo(() => {
    if (effectiveSource === 'party' && activePartyCode && partyCombatState) {
      return partyCombatState;
    }
    if (mode === 'sheet' && effectiveSource === 'solo' && sheetCharacter?.soloCombat) {
      return sheetCharacter.soloCombat as unknown as PartyCombatTrackerState;
    }
    return localState;
  }, [effectiveSource, activePartyCode, partyCombatState, mode, sheetCharacter?.soloCombat, localState]);

  useEffect(() => {
    if (effectiveSource === 'solo' && mode !== 'sheet') {
      try {
        localStorage.setItem(LOCAL_COMBAT_KEY, JSON.stringify(localState));
      } catch {
        // ignore
      }
    }
  }, [effectiveSource, mode, localState]);

  // Keep selectedMemberIds seeded with partyMembers
  useEffect(() => {
    if (selectedMemberIds.length === 0 && partyMembers.length > 0) {
      setSelectedMemberIds(partyMembers.map((m) => m.id));
    }
  }, [partyMembers, selectedMemberIds.length]);

  const viewerProjection = useMemo(
    () => filterCombatSessionForViewer(rawState, user?.uid, isGmOwner),
    [rawState, user?.uid, isGmOwner]
  );

  const visibleCombatants = viewerProjection.visibleCombatants;
  const activeActors = useMemo(
    () =>
      getActiveSegmentActors({
        ...rawState,
        combatants: visibleCombatants,
      }),
    [rawState, visibleCombatants]
  );

  const commitState = async (
    updater: (prev: PartyCombatTrackerState) => PartyCombatTrackerState,
    chatAnnouncement?: string,
    clockSecondsAdded?: number
  ) => {
    const next = updater(rawState);
    if (clockSecondsAdded && clockSecondsAdded > 0 && next.syncClock) {
      onAdvanceCombatClockSeconds?.(
        clockSecondsAdded,
        `Combat Second ${next.round} (+${clockSecondsAdded}s, elapsed ${formatCombatClock(next.elapsedSeconds)})`
      );
    }

    if (mode === 'sheet' && effectiveSource === 'solo' && onUpdateSheetCharacter) {
      onUpdateSheetCharacter((prev) => ({
        ...prev,
        soloCombat: next,
        // Keep active character's own combat conditions mirrored cleanly
        combatConditions:
          next.combatants.find((c) => c.charId === (sheetCharacterId || prev.id))?.conditions ??
          prev.combatConditions,
      }));
      return;
    }

    setLocalState(next);

    if (effectiveSource === 'party' && activePartyCode && user) {
      setSyncing(true);
      try {
        await savePartyCombatState(
          activePartyCode,
          {
            active: next.active,
            phase: next.phase,
            scope: next.scope,
            includedCharIds: next.includedCharIds,
            gmPrivateMode: next.gmPrivateMode,
            hideEntireCombatFromPlayers: next.hideEntireCombatFromPlayers,
            gmUid: next.gmUid || partyOwnerUid || user.uid,
            round: next.round,
            currentSegment: next.currentSegment,
            maxSegment: next.maxSegment,
            turnIndex: next.turnIndex,
            elapsedSeconds: next.elapsedSeconds,
            syncClock: next.syncClock,
            announceInChat: next.announceInChat,
            combatants: next.combatants,
            log: next.log,
            fightMode: next.fightMode,
            updatedByUid: user.uid,
            updatedByName: user.displayName || user.email?.split('@')[0] || 'GM',
          },
          { isGmOwner }
        );
        // Route combat updates into Campaign Activity Logs (never spam Party Chat!)
        if (chatAnnouncement && next.announceInChat && !next.hideEntireCombatFromPlayers) {
          const cleanSummary = chatAnnouncement.replace(/\*\*/g, '').slice(0, 280);
          await addPartyActivityLog(activePartyCode, {
            actorUid: user.uid,
            actorName: user.displayName || user.email?.split('@')[0] || 'GM',
            charName: 'Combat Tracker',
            kind: 'system',
            summary: `[Combat · Sec ${next.round} Seg ${next.currentSegment}] ${cleanSummary}`,
            detail: `Elapsed ${formatCombatClock(next.elapsedSeconds)}`,
          }).catch(() => {});
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to sync combat tracker.');
      } finally {
        setSyncing(false);
      }
    }
  };

  // ── START COMBAT FLOW ("Hey, combat is starting, choose the skill you're gonna use!") ──
  const handleStartCombatSetup = (scope: CorpsCombatScope) => {
    const existingByCharId = new Map(
      rawState.combatants.filter((c) => c.charId).map((c) => [c.charId!, c])
    );
    const nonPcCombatants = rawState.combatants.filter((c) => c.role !== 'pc');
    const pcAdditions: PartyCombatant[] = [];

    if (scope === 'solo') {
      if (sheetCharacter) {
        const cid = sheetCharacterId || sheetCharacter.id || 'solo_pc';
        pcAdditions.push(
          existingByCharId.get(cid) ||
            buildCombatantFromSheet(sheetCharacter, cid, user?.uid || 'local', user?.displayName || 'Player')
        );
      } else if (partyMembers.length > 0) {
        const mine = partyMembers.find((m) => m.ownerId === user?.uid) || partyMembers[0];
        const parsed = parseSharedCharacterPayload(mine);
        if (parsed && 'attrs' in parsed && !('skillCostMode' in parsed)) {
          pcAdditions.push(buildCombatantFromSheet(parsed as CorpsCharacter, mine.id, mine.ownerId, mine.ownerName));
        }
      }
    } else {
      const targetMembers =
        scope === 'all_party'
          ? partyMembers
          : partyMembers.filter((m) => selectedMemberIds.includes(m.id));
      for (const snap of targetMembers) {
        const existing = existingByCharId.get(snap.id);
        if (existing) {
          pcAdditions.push({ ...existing, skillDeclared: false });
          continue;
        }
        const ch = parseSharedCharacterPayload(snap);
        if (ch && 'attrs' in ch && !('skillCostMode' in ch)) {
          pcAdditions.push(buildCombatantFromSheet(ch as CorpsCharacter, snap.id, snap.ownerId, snap.ownerName));
        } else {
          const dmg = ch ? computeMemberDamageSummary(ch) : null;
          pcAdditions.push(
            createDefaultCombatant({
              id: makeSafeId('cbt'),
              name: snap.name || 'Operative',
              role: 'pc',
              ownerUid: snap.ownerId,
              charId: snap.id,
              openingSkillName: 'Awareness / Ready',
              openingSkillLevel: 5,
              skillDeclared: false,
              nl: dmg?.totalNl || 0,
              lt: dmg?.totalLt || 0,
              imp: dmg?.maxImp || 0,
              impairmentPenalty: dmg?.maxImp || 0,
              bleeding: Boolean(dmg && dmg.activeBleeders > 0),
              notes: snap.ownerName ? `Player: ${snap.ownerName}` : '',
            })
          );
        }
      }
    }

    const merged = [
      ...pcAdditions.map((c) => ({ ...c, skillDeclared: false })),
      ...nonPcCombatants.map((c) => ({ ...c, skillDeclared: c.role !== 'pc' ? true : false })),
    ];

    void commitState(
      (prev) => ({
        ...prev,
        active: true,
        phase: 'awaiting_skills',
        scope,
        includedCharIds: pcAdditions.map((c) => c.charId || '').filter(Boolean),
        round: 1,
        elapsedSeconds: prev.elapsedSeconds || 0,
        combatants: merged,
        log: [
          {
            id: makeSafeId('clog'),
            round: 1,
            segment: 0,
            timestampMs: Date.now(),
            actorName: 'Combat',
            text: `Combat is starting (${scope === 'all_party' ? 'Full Party' : scope === 'selected_party' ? `${pcAdditions.length} Selected` : 'Solo'}) — choose the skill you're going to use!`,
          },
          ...(prev.log || []),
        ].slice(0, 60),
      }),
      `⚔️ **Combat is starting!** Choose the opening skill you're going to use (CORPS Initiative = Skill + Weapon Init − Impairment ± Modifiers).`
    );
    setShowScopePicker(false);
    onNotify("Combat started — have each combatant choose the skill they're going to use, then lock Initiative!");
  };

  const handleLockInitiativeAndGo = () => {
    if (rawState.combatants.length === 0) return;
    const { session: nextSession, firstActors, highestSegment } = startCorpsCombatRound(
      {
        ...rawState,
        combatants: rawState.combatants.map((c) => ({ ...c, skillDeclared: true })),
      },
      rawState.round
    );
    const visibleFirst = firstActors.filter((c) => !c.hiddenFromPlayers);
    const firstNames =
      visibleFirst.length > 0
        ? visibleFirst.map((c) => `**${c.name}** (Seg ${c.initiative} · ${c.openingSkillName})`).join(', ')
        : `Segment ${highestSegment}`;

    void commitState(
      (prev) => ({
        ...nextSession,
        id: prev.id,
        log: [
          {
            id: makeSafeId('clog'),
            round: nextSession.round,
            segment: highestSegment,
            timestampMs: Date.now(),
            actorName: 'Initiative',
            text: `Second ${nextSession.round} Initiative locked! Highest Segment: ${highestSegment} — Acts First: ${firstActors.map((c) => c.name).join(', ')}`,
            gmOnly: firstActors.every((c) => c.hiddenFromPlayers),
          },
          ...(nextSession.log || []),
        ].slice(0, 60),
      }),
      `🎯 **Second ${nextSession.round} Initiative Locked (Top Segment ${highestSegment})** — Acts First: ${firstNames}`
    );
  };

  const handleImportEncounterNpcs = (asHidden: boolean) => {
    const activeNpcs = encounterNpcs.filter((n) => n.status !== 'dead' && n.status !== 'fled');
    if (activeNpcs.length === 0) {
      onNotify('No active NPCs in the current encounter to import.');
      return;
    }
    const existingNames = new Set(rawState.combatants.map((c) => c.name.toLowerCase()));
    const additions: PartyCombatant[] = [];
    for (const n of activeNpcs) {
      if (existingNames.has(n.name.toLowerCase())) continue;
      const topSk =
        (n.skills || []).slice().sort((a, b) => b.level - a.level)[0] || {
          name: 'Awareness',
          level: Math.round(Number(n.attrs.AWR || n.attrs.AGL || 5)),
        };
      additions.push(
        createDefaultCombatant({
          id: makeSafeId('cbt'),
          name: n.name,
          role: n.role === 'ally' ? 'ally' : n.role === 'npc' ? 'npc' : 'enemy',
          hiddenFromPlayers: asHidden,
          openingSkillName: topSk.name,
          openingSkillLevel: topSk.level,
          skillDeclared: true,
          impairmentPenalty: n.impairment || 0,
          baseDefense: Math.round((Number(n.attrs.AGL) || 5) / 2),
          aglAttr: Number(n.attrs.AGL) || 5,
          status: n.status === 'unconscious' ? 'unconscious' : n.status === 'stunned' ? 'stunned' : 'active',
          nl: n.nlDamage || 0,
          lt: n.ltDamage || 0,
          imp: n.impairment || 0,
          bleeding: Boolean(n.bleedingNote?.trim()),
          notes: n.weaponSummary || n.archetype || '',
          availableSkills: (n.skills || []).map((s) => ({ name: s.name, level: s.level })),
        })
      );
    }
    if (additions.length === 0) {
      onNotify('All active encounter NPCs are already in the combat tracker.');
      return;
    }
    void commitState((prev) => ({
      ...prev,
      gmPrivateMode: prev.gmPrivateMode || asHidden,
      combatants: sortCorpsCombatants([...prev.combatants, ...additions]),
    }));
    onNotify(`Imported ${additions.length} NPC${additions.length === 1 ? '' : 's'}${asHidden ? ' (GM Hidden)' : ''}.`);
  };

  const handleAddCustom = () => {
    const name = newName.trim();
    if (!name) return;
    const entry = createDefaultCombatant({
      id: makeSafeId('cbt'),
      name,
      role: newRole,
      hiddenFromPlayers: isGmOwner && newHidden,
      openingSkillName: newSkillName.trim() || 'Combat Skill',
      openingSkillLevel: newSkillLvl,
      weaponInitMod: newWeaponInit,
      skillDeclared: true,
    });
    setNewName('');
    void commitState((prev) => ({
      ...prev,
      gmPrivateMode: prev.gmPrivateMode || (isGmOwner && newHidden),
      combatants: sortCorpsCombatants([...prev.combatants, entry]),
    }));
  };

  const handleAddSelfSheet = () => {
    if (!sheetCharacter) return;
    const cid = sheetCharacterId || sheetCharacter.id || 'solo_pc';
    if (rawState.combatants.some((c) => c.charId === cid)) {
      onNotify(`${sheetCharacter.name || 'Character'} is already in this combat.`);
      return;
    }
    const entry = buildCombatantFromSheet(sheetCharacter, cid, user?.uid || 'local', user?.displayName || 'Player');
    void commitState((prev) => ({
      ...prev,
      combatants: sortCorpsCombatants([...prev.combatants, entry]),
    }));
  };

  const updateCombatant = (id: string, patch: Partial<PartyCombatant>) => {
    void commitState((prev) => ({
      ...prev,
      combatants: sortCorpsCombatants(
        prev.combatants.map((c) => {
          if (c.id !== id) return c;
          const merged: PartyCombatant = { ...c, ...patch };
          const recomputedInit = computeCorpsInitiative(merged);
          const initChanged =
            patch.openingSkillLevel !== undefined ||
            patch.weaponInitMod !== undefined ||
            patch.impairmentPenalty !== undefined ||
            patch.readying !== undefined ||
            patch.heldBonus !== undefined ||
            patch.arc !== undefined ||
            patch.miscInitMod !== undefined;
          if (initChanged && patch.initiative === undefined) {
            merged.initiative = recomputedInit;
            merged.initMod = merged.openingSkillLevel;
            if (prev.phase !== 'in_progress' || merged.actionsTakenThisTurn === 0) {
              merged.nextActionSegment =
                merged.status === 'dead' || merged.status === 'unconscious' || merged.status === 'fled'
                  ? null
                  : recomputedInit;
            }
          }
          return merged;
        })
      ),
    }));
  };

  const handleCombatantAction = (
    c: PartyCombatant,
    kind: 'act' | 'hold' | 'block' | 'ki' | 'aim' | 'done'
  ) => {
    const multiPen = computeMultiActionDiffPenalty(c.actionsTakenThisTurn);
    const kiCap = computeGatheringKiCap(c);
    let summary = '';
    if (kind === 'act') {
      summary = `Acted on Seg ${rawState.currentSegment} (${c.openingSkillName}${multiPen > 0 ? `, +${multiPen} Diff` : ''}${c.gatheringKiSegments > 0 ? `, released +${c.gatheringKiSegments} Ki STR` : ''})`;
    } else if (kind === 'hold') {
      summary = `Held action on Seg ${rawState.currentSegment} (pre-empt or +2 Init next sec)`;
    } else if (kind === 'block') {
      const mode: CorpsCombatWeaponDefense = c.weaponDefense !== 'none' ? c.weaponDefense : 'block';
      summary = c.freeCarryOverBlock
        ? `Used FREE carry-over ${mode.replace('_', ' ')} on Seg ${rawState.currentSegment} (0 penalty, no multi-action penalty)`
        : `Blocked (${mode.replace('_', ' ')}) on Seg ${rawState.currentSegment}${multiPen > 0 ? ` (+${multiPen} Diff)` : ''} — carries over free Block if last action`;
    } else if (kind === 'ki') {
      const nextKi = Math.min(kiCap, c.gatheringKiSegments + 1);
      summary = `Gathered Ki (${nextKi}/${kiCap}: +${nextKi} STR dmg / −${nextKi} Base Def) — counts as held if last action`;
    } else if (kind === 'aim') {
      const nextAim = c.aimSeconds + 1;
      summary = `Aimed (${nextAim}s total → −${computeAimBonus(nextAim)} Diff) — counts as held if last action`;
    } else {
      summary = `Ended actions for Second ${rawState.round}`;
    }

    const next = recordCombatantAction(rawState, c.id, summary, {
      hold: kind === 'hold',
      block: kind === 'block',
      blockMode: c.weaponDefense !== 'none' ? c.weaponDefense : 'block',
      gatherKi: kind === 'ki',
      aim: kind === 'aim',
      releaseKi: kind === 'act' && c.gatheringKiSegments > 0,
      doneForSecond: kind === 'done',
      gmOnly: Boolean(c.hiddenFromPlayers),
    });

    void commitState(
      (prev) => ({ ...next, id: prev.id }),
      !c.hiddenFromPlayers ? `${c.name}: ${summary}` : undefined
    );
  };

  const handleAdvanceSegment = (jumpToNextActive: boolean) => {
    if (rawState.combatants.length === 0) return;
    const { session: next, wrappedNewSecond, expiredConditions, activeActors: nowActing } =
      advanceCorpsSegmentOrRound(rawState, {
        jumpToNextActiveSegment: jumpToNextActive,
        promptSkillsOnNewRound: false,
      });

    const visibleNow = nowActing.filter((c) => !c.hiddenFromPlayers);
    const msg = wrappedNewSecond
      ? `⏱️ **Second ${next.round}** (${formatCombatClock(next.elapsedSeconds)} elapsed) — Top Segment **${next.currentSegment}**${
          visibleNow.length > 0 ? ` · Acts First: **${visibleNow.map((a) => a.name).join(', ')}**` : ''
        }`
      : visibleNow.length > 0
        ? `▶️ **Seg ${next.currentSegment}** (Sec ${next.round}) — Acting now: **${visibleNow.map((a) => a.name).join(', ')}**`
        : undefined;

    void commitState((prev) => ({ ...next, id: prev.id }), msg, wrappedNewSecond ? 1 : 0);
    if (expiredConditions.length > 0) {
      onNotify(
        `Expired: ${expiredConditions.map((e) => `${e.combatantName} (${e.conditionLabel})`).join(', ')}`
      );
    }
  };

  const handleForceNextSecondPromptSkills = () => {
    const { session: next } = advanceCorpsSegmentOrRound(
      { ...rawState, currentSegment: 0 },
      { promptSkillsOnNewRound: true }
    );
    void commitState(
      (prev) => ({ ...next, id: prev.id }),
      `🔔 **Second ${next.round}** (${formatCombatClock(next.elapsedSeconds)} elapsed) — Choose your opening skill for this second!`,
      1
    );
  };

  const handleEndCombatTurn = () => {
    if (rawState.combatants.length === 0) return;
    const { session: next, expiredConditions, activeActors: nowActing } = endCorpsCombatTurn(rawState, {
      promptSkillsOnNewRound: false,
    });
    const visibleNow = nowActing.filter((c) => !c.hiddenFromPlayers);
    const msg = `⏭️ **Turn Ended (+1s) → Second ${next.round}** (${formatCombatClock(next.elapsedSeconds)} elapsed) — Top Segment **${next.currentSegment}**${
      visibleNow.length > 0 ? ` · Acts First: **${visibleNow.map((a) => a.name).join(', ')}**` : ''
    }`;
    void commitState((prev) => ({ ...next, id: prev.id }), msg, 1);
    if (expiredConditions.length > 0) {
      onNotify(
        `Expired: ${expiredConditions.map((e) => `${e.combatantName} (${e.conditionLabel})`).join(', ')}`
      );
    }
  };

  const handleToggleCondition = (c: PartyCombatant, presetKind: CorpsConditionKind) => {
    const existing = (c.conditions || []).find((x) => x.kind === presetKind);
    if (existing) {
      const nextConds = c.conditions.filter((x) => x.kind !== presetKind);
      updateCombatant(c.id, {
        conditions: nextConds,
        bleeding: presetKind === 'bleeding' ? false : c.bleeding,
        status:
          (presetKind === 'unconscious' && c.status === 'unconscious') ||
          (presetKind === 'stunned' && c.status === 'stunned')
            ? 'active'
            : c.status,
      });
      return;
    }
    const preset = CORPS_CONDITION_PRESETS.find((p) => p.kind === presetKind)!;
    const added: CorpsCombatCondition = {
      id: makeSafeId('cond'),
      kind: preset.kind,
      label: preset.label,
      penalty: preset.defaultPenalty,
      remainingSec: preset.defaultSec,
      note: preset.note,
    };
    const nextPatch: Partial<PartyCombatant> = {
      conditions: [...(c.conditions || []), added],
    };
    if (presetKind === 'unconscious') nextPatch.status = 'unconscious';
    if (presetKind === 'stunned' && c.status === 'active') nextPatch.status = 'stunned';
    if (presetKind === 'knocked_down') nextPatch.stance = 'prone';
    if (presetKind === 'bleeding') nextPatch.bleeding = true;
    updateCombatant(c.id, nextPatch);
  };

  const handleAddManualShock = (c: PartyCombatant, amt: number) => {
    const val = Math.max(1, Math.min(20, Math.round(amt || 1)));
    const acc = accumulateCorpsSeverity(c.turnShockHighest || 0, c.turnShockHitCount || 0, val);
    const txt = `⚡ Shock +${acc.delta} → ${acc.total} total (incoming ${val}, hits ${acc.count})`;
    void commitState(
      (prev) => ({
        ...prev,
        combatants: prev.combatants.map((x) =>
          x.id !== c.id
            ? x
            : {
                ...x,
                turnShock: true,
                turnShockHighest: acc.highest,
                turnShockHitCount: acc.count,
                turnShockValue: acc.total,
              }
        ),
        log: [
          {
            id: makeSafeId('clog'),
            round: prev.round,
            segment: prev.currentSegment,
            timestampMs: Date.now(),
            actorName: c.name,
            text: txt,
            gmOnly: Boolean(c.hiddenFromPlayers),
          },
          ...(prev.log || []),
        ].slice(0, 60),
      }),
      !c.hiddenFromPlayers ? `${c.name}: ${txt}` : undefined
    );
    setLastCheckBanner(`${c.name} — ${txt}`);
  };

  const handleRollStunCheck = (c: PartyCombatant) => {
    const stunInfo = computeCorpsStunDifficulty(stunDmgInput, stunLocInput);
    const wil = Math.max(1, Math.round(Number(c.wilAttr) || 5));
    if (stunInfo.difficulty <= 0) {
      setLastCheckBanner(`${c.name} — Stun Check: ${stunInfo.note}`);
      setPendingStunResult(null);
      return;
    }
    const res = evaluateCorpsCheck({
      label: `${c.name} — Stun WIL Check (${stunLocInput})`,
      baseSkill: wil,
      difficulty: stunInfo.difficulty,
    });
    const failed = res.outcome === 'failure' || res.outcome === 'impossible';
    const summary = `${res.summaryText} [${stunInfo.note}]`;
    setLastCheckBanner(summary);
    setPendingStunResult({
      combatantId: c.id,
      combatantName: c.name,
      difficulty: stunInfo.difficulty,
      wil,
      failed,
      summary,
    });
  };

  const handleApplyStunDuration = (endsNextRound: boolean) => {
    if (!pendingStunResult) return;
    const { combatantId, combatantName } = pendingStunResult;
    const remSec = endsNextRound ? 2 : 1;
    const label = endsNextRound ? 'Stunned (Ends Next Round)' : 'Stunned (Ends This Round)';
    void commitState(
      (prev) => ({
        ...prev,
        combatants: prev.combatants.map((x) => {
          if (x.id !== combatantId) return x;
          const filtered = (x.conditions || []).filter((cd) => cd.kind !== 'stunned');
          return {
            ...x,
            status: x.status === 'active' ? 'stunned' : x.status,
            conditions: [
              ...filtered,
              {
                id: makeSafeId('cond'),
                kind: 'stunned',
                label,
                penalty: 2,
                remainingSec: remSec,
                note: endsNextRound ? 'CORPS p. 50 RAW: Stun lasts until end of next round' : 'Stun ends at end of this round',
              },
            ],
          };
        }),
        log: [
          {
            id: makeSafeId('clog'),
            round: prev.round,
            segment: prev.currentSegment,
            timestampMs: Date.now(),
            actorName: combatantName,
            text: `Applied ${label}`,
          },
          ...(prev.log || []),
        ].slice(0, 60),
      }),
      `💫 **${combatantName}** — Applied **${label}**`
    );
    setPendingStunResult(null);
  };

  const handleAddActiveDefense = (
    c: PartyCombatant,
    kind: 'block' | 'parry' | 'called_block',
    comboFlag: boolean,
    calledLoc?: string
  ) => {
    const newEntry: CorpsActiveDefenseEntry = {
      id: makeSafeId('def'),
      kind,
      skillName: kind === 'parry' ? 'Parry' : kind === 'called_block' ? 'Called Block' : 'Block',
      skillLevel: Math.max(0, c.blockSkill || c.openingSkillLevel || 0),
      weaponInitMod: c.weaponInitMod,
      isWeaponOrShield: kind === 'parry',
      calledLocation: kind === 'called_block' ? (calledLoc || 'torso') : undefined,
      comboPenalty: comboFlag,
      carriedOver: false,
    };
    const nextDefs = [...(Array.isArray(c.activeDefenses) ? c.activeDefenses : []), newEntry];
    const synced = syncLegacyDefenseSummary({
      ...c,
      activeDefenses: nextDefs,
      lastActionKind: 'block',
      holdingAction: true,
    });
    updateCombatant(c.id, {
      activeDefenses: synced.activeDefenses,
      weaponDefense: synced.weaponDefense,
      calledBlockLocation: synced.calledBlockLocation,
      lastActionKind: 'block',
      holdingAction: true,
    });
  };

  const handleRemoveActiveDefense = (c: PartyCombatant, defId: string) => {
    const nextDefs = (Array.isArray(c.activeDefenses) ? c.activeDefenses : []).filter((d) => d.id !== defId);
    const synced = syncLegacyDefenseSummary({ ...c, activeDefenses: nextDefs });
    updateCombatant(c.id, {
      activeDefenses: synced.activeDefenses,
      weaponDefense: synced.weaponDefense,
      calledBlockLocation: synced.calledBlockLocation,
    });
  };

  const handleExecuteTacticalAction = (c: PartyCombatant) => {
    const isCombo = composerMode === 'combo';
    const preMultiPen = computeMultiActionDiffPenalty(c.actionsTakenThisTurn);
    const comboDiffMod = isCombo ? 1 : 0;
    const defSelf = computeCombatantDefenses(c);
    const aimB = computeAimBonus(c.aimSeconds);
    const condPen = (c.conditions || []).reduce(
      (s, cond) => s + (cond.kind === 'unconscious' ? 0 : Math.max(0, cond.penalty || 0)),
      0
    );
    const pickedSkillOpt = c.availableSkills?.find((s) => s.name === c.openingSkillName);
    const isUntrainedApt = Boolean(pickedSkillOpt?.isUntrainedAptitude);

    const slotsToRun = isCombo
      ? [
          {
            idx: 1,
            kind: slot1Kind,
            targetId: slot1TargetId,
            defenseId: slot1DefenseId,
            hitLoc: slot1HitLoc,
            modus: slot1Modus,
            limb: slot1Limb,
            miscDiff: slot1MiscDiff,
            dv: slot1Dv,
            dmgClass: slot1DmgClass,
            unarmed: slot1Unarmed,
          },
          {
            idx: 2,
            kind: slot2Kind,
            targetId: slot2TargetId,
            defenseId: slot2DefenseId,
            hitLoc: slot2HitLoc,
            modus: slot2Modus,
            limb: slot2Limb,
            miscDiff: slot2MiscDiff,
            dv: slot2Dv,
            dmgClass: slot2DmgClass,
            unarmed: slot2Unarmed,
          },
        ]
      : [
          {
            idx: 1,
            kind: slot1Kind,
            targetId: slot1TargetId,
            defenseId: slot1DefenseId,
            hitLoc: slot1HitLoc,
            modus: slot1Modus,
            limb: slot1Limb,
            miscDiff: slot1MiscDiff,
            dv: slot1Dv,
            dmgClass: slot1DmgClass,
            unarmed: slot1Unarmed,
          },
        ];

    const summaryLines: string[] = [];
    let updatedCombatants = [...rawState.combatants];
    let newActiveDefsForActor = [...(Array.isArray(c.activeDefenses) ? c.activeDefenses : [])];
    let firstRiskCandidate: typeof pendingRiskCheck = null;

    for (const sl of slotsToRun) {
      if (sl.kind !== 'attack') {
        const offHand = isOffHandLimb(sl.limb, c.handedness);
        const offPen = computeOffHandPenalty('block', offHand, c.ambidexterityOffset ?? 0);
        const entry: CorpsActiveDefenseEntry = {
          id: makeSafeId('def'),
          kind: sl.kind,
          skillName: sl.kind === 'parry' ? 'Parry' : sl.kind === 'called_block' ? 'Called Block' : 'Block',
          skillLevel: Math.max(0, (c.blockSkill || c.openingSkillLevel || 0) - offPen.diffPenalty),
          weaponInitMod: c.weaponInitMod,
          isWeaponOrShield: sl.kind === 'parry',
          calledLocation: sl.kind === 'called_block' ? (sl.hitLoc !== 'random' ? sl.hitLoc : 'torso') : undefined,
          limb: sl.limb === 'rArm' || sl.limb === 'lArm' || sl.limb === 'both_arms' ? sl.limb : 'rArm',
          comboPenalty: isCombo,
          carriedOver: false,
        };
        newActiveDefsForActor.push(entry);
        const defBonusInfo = computeActiveDefenseBonus(entry);
        summaryLines.push(
          `${isCombo ? `[Slot ${sl.idx}] ` : ''}Declared ${defBonusInfo.note}${offPen.note ? ` · ${offPen.note}` : ''}`
        );
        continue;
      }

      const target = updatedCombatants.find((x) => x.id === sl.targetId);
      const isKick = sl.limb === 'rLeg' || sl.limb === 'lLeg';
      const limbCat: CorpsActionLimbCategory = isKick
        ? 'kick_leg'
        : sl.limb === 'both_arms'
          ? 'weapon_2h'
          : 'punch_melee_1h';
      const limbImp = computeLimbImpairment(c.locImp, limbCat, sl.limb, c.impairmentPenalty);
      const offHand = isOffHandLimb(sl.limb, c.handedness);
      const offPen = computeOffHandPenalty(sl.unarmed ? 'unarmed' : 'weapon', offHand, c.ambidexterityOffset ?? 0);
      const calledMod = sl.hitLoc !== 'random' ? getCorpsCalledShotMod(sl.hitLoc) : 0;
      const resolvedLoc =
        sl.hitLoc !== 'random' ? sl.hitLoc : rollCorpsHitLocation(sl.unarmed ? (isKick ? 1 : -1) : 0).locKey;

      const targetDef = target
        ? computeCombatantDefenses(target, resolvedLoc, {
            selectedDefenseId: sl.defenseId || undefined,
          })
        : null;
      const baseDiff = targetDef ? targetDef.modifiedDef : quickCheckDiff;
      const totalMiscDiff = condPen + calledMod + offPen.diffPenalty + comboDiffMod + (Number(sl.miscDiff) || 0);

      const chk = evaluateCorpsCheck({
        label: `${c.name}${isCombo ? ` [Combo ${sl.idx}]` : ''} (${sl.modus}) → ${target ? target.name : `Diff ${quickCheckDiff}`}`,
        baseSkill: c.openingSkillLevel + (c.weaponSkillMod || 0),
        difficulty: baseDiff,
        woundPenalty: limbImp.total,
        defenseAttackPenalty: defSelf.attackPenaltyFromDefense,
        multiActionPenalty: preMultiPen,
        aimBonus: aimB,
        miscDiffMod: totalMiscDiff,
        isAttack: true,
        isUntrainedAptitude: isUntrainedApt,
      });

      if (chk.canRiskSolidHit && !firstRiskCandidate) {
        firstRiskCandidate = {
          combatantId: c.id,
          actorName: c.name,
          label: chk.label,
          baseSkill: c.openingSkillLevel + (c.weaponSkillMod || 0),
          difficulty: baseDiff,
          woundPenalty: limbImp.total,
          defenseAttackPenalty: defSelf.attackPenaltyFromDefense,
          multiActionPenalty: preMultiPen,
          aimBonus: aimB,
          miscDiffMod: totalMiscDiff,
          gmOnly: Boolean(c.hiddenFromPlayers),
          autoSummary: chk.summaryText,
        };
      }

      if (target && targetDef) {
        const bp = resolveBlockParryOutcome({
          attackEffSkill: chk.effectiveSkill,
          attackRoll: chk.roll,
          baseDefense: targetDef.effectiveBaseDef + (calledMod + offPen.diffPenalty + comboDiffMod + (Number(sl.miscDiff) || 0) + preMultiPen + condPen - aimB),
          modifiedDefense: chk.effectiveDifficulty,
          incomingDv: sl.dv + defSelf.kiDamageStrBonus,
          incomingDmgClass: sl.dmgClass,
          isIncomingUnarmed: sl.unarmed,
          defense: targetDef.selectedDefense,
          targetLocArmor: target.armorSoak || 0,
          blockingLimbArmor: target.armorSoak || 0,
          defenderPainTolerance: target.painTolerance || 0,
          attackerLimbArmor: c.armorSoak || 0,
        });
        // Spend chosen block/parry from target if intercepted or used
        if (targetDef.selectedDefense && bp.outcome !== 'miss_base') {
          updatedCombatants = updatedCombatants.map((tc) => {
            if (tc.id !== target.id) return tc;
            const remDefs = (tc.activeDefenses || []).filter((d) => d.id !== targetDef.selectedDefense!.id);
            return syncLegacyDefenseSummary({ ...tc, activeDefenses: remDefs });
          });
        }
        summaryLines.push(
          `${chk.summaryText} · Loc ${resolvedLoc}${sl.modus === 'thrust' ? ' (Thrust −1 Imp / AP vs soft)' : ''}${offPen.note ? ` · ${offPen.note}` : ''} → ${bp.summary}`
        );
      } else {
        summaryLines.push(
          `${chk.summaryText} · Loc ${resolvedLoc}${offPen.note ? ` · ${offPen.note}` : ''}`
        );
      }
    }

    const joined = summaryLines.join(' | ');
    setLastCheckBanner(joined);
    setPendingRiskCheck(firstRiskCandidate);

    const actionsDelta = isCombo ? 2 : 1;
    const nextSeg = rawState.currentSegment - 2 < 0 ? null : rawState.currentSegment - 2;
    updatedCombatants = updatedCombatants.map((x) => {
      if (x.id !== c.id) return x;
      return syncLegacyDefenseSummary({
        ...x,
        activeDefenses: newActiveDefsForActor,
        actionsTakenThisTurn: x.actionsTakenThisTurn + actionsDelta,
        nextActionSegment: nextSeg,
        combinationActive: isCombo,
        gatheringKiSegments: 0,
      });
    });

    void commitState(
      (prev) => ({
        ...prev,
        combatants: sortCorpsCombatants(updatedCombatants),
        log: [
          {
            id: makeSafeId('clog'),
            round: prev.round,
            segment: prev.currentSegment,
            timestampMs: Date.now(),
            actorName: c.name,
            text: joined,
            gmOnly: Boolean(c.hiddenFromPlayers),
          },
          ...(prev.log || []),
        ].slice(0, 60),
      }),
      !c.hiddenFromPlayers ? `⚔️ **${c.name}**: ${joined}` : undefined
    );
  };

  const handleQuickCombatCheck = (c: PartyCombatant) => {
    const def = computeCombatantDefenses(c);
    const multiPen = computeMultiActionDiffPenalty(c.actionsTakenThisTurn);
    const condPen = (c.conditions || []).reduce(
      (s, cond) => s + (cond.kind === 'unconscious' ? 0 : Math.max(0, cond.penalty || 0)),
      0
    );
    const aimB = computeAimBonus(c.aimSeconds);
    const pickedOpt = c.availableSkills?.find((s) => s.name === c.openingSkillName);
    const res = evaluateCorpsCheck({
      label: `${c.name} — ${c.openingSkillName}`,
      baseSkill: c.openingSkillLevel + (c.weaponSkillMod || 0),
      difficulty: quickCheckDiff,
      woundPenalty: c.impairmentPenalty,
      defenseAttackPenalty: def.attackPenaltyFromDefense,
      multiActionPenalty: multiPen,
      aimBonus: aimB,
      miscDiffMod: condPen,
      isAttack: true,
      isUntrainedAptitude: Boolean(pickedOpt?.isUntrainedAptitude),
    });
    const kiTxt = def.kiDamageStrBonus > 0 ? ` · Ki +${def.kiDamageStrBonus} STR DV` : '';
    setLastCheckBanner(`${res.summaryText}${kiTxt}`);
    if (res.canRiskSolidHit) {
      setPendingRiskCheck({
        combatantId: c.id,
        actorName: c.name,
        label: res.label,
        baseSkill: c.openingSkillLevel + (c.weaponSkillMod || 0),
        difficulty: quickCheckDiff,
        woundPenalty: c.impairmentPenalty,
        defenseAttackPenalty: def.attackPenaltyFromDefense,
        multiActionPenalty: multiPen,
        aimBonus: aimB,
        miscDiffMod: condPen,
        gmOnly: Boolean(c.hiddenFromPlayers),
        autoSummary: `${res.summaryText}${kiTxt}`,
      });
    } else {
      setPendingRiskCheck(null);
    }
    void commitState(
      (prev) => ({
        ...prev,
        log: [
          {
            id: makeSafeId('clog'),
            round: prev.round,
            segment: prev.currentSegment,
            timestampMs: Date.now(),
            actorName: c.name,
            text: `${res.summaryText}${kiTxt}`,
            gmOnly: Boolean(c.hiddenFromPlayers),
          },
          ...(prev.log || []),
        ].slice(0, 60),
      }),
      !c.hiddenFromPlayers ? `🎲 **${res.summaryText}${kiTxt}**` : undefined
    );
  };

  const handleConfirmRiskRoll = () => {
    if (!pendingRiskCheck) return;
    const p = pendingRiskCheck;
    const res = evaluateCorpsCheck({
      label: p.label,
      baseSkill: p.baseSkill,
      difficulty: p.difficulty,
      woundPenalty: p.woundPenalty,
      defenseAttackPenalty: p.defenseAttackPenalty,
      multiActionPenalty: p.multiActionPenalty,
      aimBonus: p.aimBonus,
      miscDiffMod: p.miscDiffMod,
      isAttack: true,
      riskRollForSolidHit: true,
    });
    setPendingRiskCheck(null);
    setLastCheckBanner(res.summaryText);
    void commitState(
      (prev) => ({
        ...prev,
        log: [
          {
            id: makeSafeId('clog'),
            round: prev.round,
            segment: prev.currentSegment,
            timestampMs: Date.now(),
            actorName: p.actorName,
            text: res.summaryText,
            gmOnly: p.gmOnly,
          },
          ...(prev.log || []),
        ].slice(0, 60),
      }),
      !p.gmOnly ? `🎲 **${res.summaryText}**` : undefined
    );
  };

  const removeCombatant = (id: string) => {
    void commitState((prev) => ({
      ...prev,
      combatants: prev.combatants.filter((c) => c.id !== id),
    }));
  };

  const canEditCombatant = (c: PartyCombatant): boolean => {
    if (isGmOwner || (mode === 'sheet' && String(effectiveSource) === 'solo')) return true;
    return Boolean(user?.uid && c.ownerUid && c.ownerUid === user.uid);
  };

  // Build segment track pills from maxSegment down to 0
  const segmentNumbers = useMemo(() => {
    const top = Math.max(rawState.maxSegment, rawState.currentSegment, 1);
    const cappedTop = Math.min(top, 20);
    const arr: number[] = [];
    for (let s = cappedTop; s >= 0; s--) arr.push(s);
    return arr;
  }, [rawState.maxSegment, rawState.currentSegment]);

  return (
    <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5 text-xs">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Swords className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h3 className="text-sm font-bold text-[var(--ink-main)]">
            CORPS Combat &amp; Initiative Tracker
          </h3>
          {mode === 'sheet' && (
            <div className="inline-flex border border-[var(--border-line)]">
              <button
                type="button"
                disabled={!canUsePartyCombat}
                onClick={() => setSheetSource('party')}
                title={canUsePartyCombat ? 'Sync with linked Party Combat' : 'Link character to a Party first'}
                className={`px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer disabled:opacity-40 ${
                  effectiveSource === 'party'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                }`}
              >
                Party Combat
              </button>
              <button
                type="button"
                onClick={() => setSheetSource('solo')}
                className={`px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer ${
                  effectiveSource === 'solo'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                }`}
              >
                Solo Combat
              </button>
            </div>
          )}
          {effectiveSource === 'party' && activePartyCode && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-bold border border-emerald-600/50 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
              <Radio className={`w-3 h-3 ${rawState.active ? 'animate-pulse' : ''}`} />
              Party Synced{syncing ? '…' : ''}
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-mono-num font-bold border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]">
            Sec {rawState.round} · Seg {rawState.currentSegment}
          </span>
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]"
            title="Total elapsed combat time counted in the Recovery / Party Clock (1 CORPS turn = 1 second)"
          >
            <Clock className="w-3 h-3 text-[var(--accent)]" />
            {formatCombatClock(rawState.elapsedSeconds)}
          </span>
          {rawState.hideEntireCombatFromPlayers && isGmOwner && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold border border-purple-600/60 bg-purple-600/15 text-purple-700 dark:text-purple-300">
              <Lock className="w-3 h-3" /> GM Private Combat
            </span>
          )}
        </div>

        {/* Top Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={rawState.syncClock}
              onChange={(e) => void commitState((prev) => ({ ...prev, syncClock: e.target.checked }))}
              className="accent-[var(--accent)]"
            />
            Count in Clock
          </label>
          {effectiveSource === 'party' && activePartyCode && (
            <label
              className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)] cursor-pointer"
              title="Write combat turn & action summaries to Campaign Activity Logs (never spams Party Chat)"
            >
              <input
                type="checkbox"
                checked={rawState.announceInChat}
                onChange={(e) => void commitState((prev) => ({ ...prev, announceInChat: e.target.checked }))}
                className="accent-[var(--accent)]"
              />
              Campaign Logs
            </label>
          )}
          <button
            type="button"
            onClick={() =>
              void commitState((prev) => ({
                ...prev,
                fightMode: prev.fightMode === 'competitive' ? 'real' : 'competitive',
              }))
            }
            title="CORPS v1.0 p. 7: Real Fight applies −2 to Competitive/Sport combat skills (and MA damage); Competitive/Sport Fight uses full skill."
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border cursor-pointer ${
              rawState.fightMode === 'competitive'
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-emerald-500'
            }`}
          >
            {rawState.fightMode === 'competitive' ? 'Sport / Comp' : 'Real Fight'}
          </button>
          {isGmOwner && effectiveSource === 'party' && (
            <button
              type="button"
              onClick={() =>
                void commitState((prev) => ({
                  ...prev,
                  gmPrivateMode: !prev.hideEntireCombatFromPlayers || prev.gmPrivateMode,
                  hideEntireCombatFromPlayers: !prev.hideEntireCombatFromPlayers,
                }))
              }
              title="GM Private Mode: hide the entire combat encounter (NPCs, segments, and logs) from non-GM party members"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border cursor-pointer ${
                rawState.hideEntireCombatFromPlayers
                  ? 'border-purple-600 bg-purple-600 text-white'
                  : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-purple-500'
              }`}
            >
              {rawState.hideEntireCombatFromPlayers ? <Lock className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {rawState.hideEntireCombatFromPlayers ? 'Private: ON' : 'Make Private'}
            </button>
          )}
          {mode === 'sheet' && sheetCharacter && (
            <button
              type="button"
              onClick={handleAddSelfSheet}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
            >
              <UserIcon className="w-3 h-3" /> + Add {sheetCharacter.name || 'Me'}
            </button>
          )}
          {isGmOwner && (
            <button
              type="button"
              onClick={() => setShowScopePicker((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5" />
              Start Combat
            </button>
          )}
          {isGmOwner && encounterNpcs.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => handleImportEncounterNpcs(false)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
              >
                + NPCs ({encounterNpcs.length})
              </button>
              {effectiveSource === 'party' && (
                <button
                  type="button"
                  onClick={() => handleImportEncounterNpcs(true)}
                  title="Import encounter NPCs hidden from players (GM-only)"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-purple-500/60 bg-purple-500/10 text-purple-700 dark:text-purple-300 hover:bg-purple-500/20 cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" /> + Hidden NPCs
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Start Combat Scope Picker ("Everyone / Selected Members / Solo") */}
      {showScopePicker && (
        <div className="border border-[var(--accent)] bg-[var(--accent-soft)] p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[var(--ink-main)]">
              Start CORPS Combat — Choose Participants
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {partyMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleStartCombatSetup('all_party')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  <Users className="w-3 h-3" /> Everyone ({partyMembers.length})
                </button>
              )}
              {partyMembers.length > 0 && (
                <button
                  type="button"
                  disabled={selectedMemberIds.length === 0}
                  onClick={() => handleStartCombatSetup('selected_party')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--accent)] disabled:opacity-40 cursor-pointer"
                >
                  Selected Only ({selectedMemberIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => handleStartCombatSetup('solo')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
              >
                <UserIcon className="w-3 h-3" /> Solo Combat
              </button>
            </div>
          </div>
          {partyMembers.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {partyMembers.map((m) => {
                const checked = selectedMemberIds.includes(m.id);
                return (
                  <label
                    key={m.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] border cursor-pointer ${
                      checked
                        ? 'border-[var(--accent)] bg-[var(--bg-surface)] font-semibold'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedMemberIds((prev) =>
                          e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                        )
                      }
                      className="accent-[var(--accent)]"
                    />
                    {m.name}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* GM Private Veil for Non-GM Players */}
      {viewerProjection.hiddenEntirely ? (
        <div className="p-5 border border-purple-500/50 bg-purple-500/10 text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-purple-700 dark:text-purple-300">
            <Lock className="w-4 h-4" /> GM Private Combat Encounter Active
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            The GM has marked this combat encounter private. Elapsed clock: <strong>{formatCombatClock(rawState.elapsedSeconds)}</strong> (Second {rawState.round}).
          </p>
        </div>
      ) : (
        <>
          {/* Phase Banner: Skill Selection Prompt vs Live Segment Countdown */}
          {rawState.phase === 'awaiting_skills' && visibleCombatants.length > 0 && (
            <div className="border-2 border-amber-500 bg-amber-500/15 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  Combat is starting — choose the skill you&apos;re going to use!
                </div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  CORPS p. 42: Each combatant picks their opening skill (+ Weapon Init − Impairment ± Readying/Held/Arc). Highest Initiative segment acts first.
                </div>
              </div>
              <button
                type="button"
                onClick={handleLockInitiativeAndGo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Lock Skills &amp; Start Second {rawState.round}
              </button>
            </div>
          )}

          {/* Active Segment Track + Who Acts First Banner */}
          {visibleCombatants.length > 0 && (
            <div className="border border-[var(--accent)] bg-[var(--accent-soft)] p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[var(--accent)] text-[var(--accent-fg)]">
                    {rawState.phase === 'awaiting_skills'
                      ? 'Skill Select'
                      : rawState.active
                        ? `Seg ${rawState.currentSegment}`
                        : 'Paused'}
                  </span>
                  {activeActors.length > 0 ? (
                    <span className="text-xs font-bold text-[var(--ink-main)]">
                      Acts First:{' '}
                      {activeActors.map((a, i) => (
                        <span key={a.id}>
                          {i > 0 && ', '}
                          <span className="underline decoration-[var(--accent)]">{a.name}</span>
                          {a.actionsTakenThisTurn > 0 && (
                            <span className="ml-1 text-[10px] font-mono-num text-amber-700 dark:text-amber-300">
                              (+{computeMultiActionDiffPenalty(a.actionsTakenThisTurn)} Diff)
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--ink-muted)]">
                      No combatants waiting on Segment {rawState.currentSegment} — advance to next active segment or Second {rawState.round + 1}.
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleAdvanceSegment(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                    title="Jump straight to the next segment where someone acts (or wrap to next 1-second turn)"
                  >
                    Next Active Seg <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdvanceSegment(false)}
                    className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                    title="Step down exactly 1 Initiative segment"
                  >
                    −1 Seg
                  </button>
                  <button
                    type="button"
                    onClick={handleEndCombatTurn}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold border border-amber-500/70 bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                    title="End the current 1-second combat turn immediately and advance to Second N+1 (+1s Clock, conditions & carryover)"
                  >
                    <Clock className="w-3 h-3" /> End Turn (+1s)
                  </button>
                  <button
                    type="button"
                    onClick={handleForceNextSecondPromptSkills}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                    title="End current second (+1s to Clock) and prompt combatants to choose skills for the next second"
                  >
                    Next Sec (Pick Skills)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void commitState((prev) => ({
                        ...prev,
                        active: !prev.active,
                        phase: prev.active ? 'paused' : 'in_progress',
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {rawState.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {rawState.active ? 'Pause' : 'Resume'}
                  </button>
                  {isGmOwner && (
                    <button
                      type="button"
                      onClick={() =>
                        void commitState(() => makeBlankCombatState(rawState.partyId, rawState.gmUid))
                      }
                      title="Clear all combatants and reset combat clock"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] text-[var(--danger)] bg-[var(--bg-surface)] hover:border-[var(--danger)] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Visual Segment Strip (Max -> 0) */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-semibold uppercase text-[var(--ink-muted)] mr-1">
                  Segs:
                </span>
                {segmentNumbers.map((seg) => {
                  const actorsHere = visibleCombatants.filter(
                    (c) =>
                      c.status !== 'dead' &&
                      c.status !== 'unconscious' &&
                      c.status !== 'fled' &&
                      c.nextActionSegment === seg
                  );
                  const isCurrent = seg === rawState.currentSegment;
                  return (
                    <button
                      key={seg}
                      type="button"
                      onClick={() =>
                        void commitState((prev) => ({
                          ...prev,
                          active: true,
                          phase: 'in_progress',
                          currentSegment: seg,
                        }))
                      }
                      title={
                        actorsHere.length > 0
                          ? `Segment ${seg}: ${actorsHere.map((a) => a.name).join(', ')}`
                          : `Segment ${seg}`
                      }
                      className={`px-1.5 py-0.5 text-[10.5px] font-mono-num border cursor-pointer ${
                        isCurrent
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                          : actorsHere.length > 0
                            ? 'border-emerald-600/60 bg-emerald-600/15 text-emerald-800 dark:text-emerald-200 font-semibold'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {seg}
                      {actorsHere.length > 0 ? ` (${actorsHere.length})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Last 1-Click Check Result Banner + Marginal Auto-Success Risk Roll Prompt */}
          {lastCheckBanner && (
            <div className="px-2.5 py-1.5 border border-sky-500/60 bg-sky-500/10 text-[11px] font-mono-num text-[var(--ink-main)] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span>🎲 {lastCheckBanner}</span>
                <button
                  type="button"
                  onClick={() => {
                    setLastCheckBanner(null);
                    setPendingRiskCheck(null);
                  }}
                  className="text-[10px] underline text-[var(--ink-muted)] cursor-pointer shrink-0"
                >
                  dismiss
                </button>
              </div>
              {pendingRiskCheck && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-sky-500/30">
                  <span className="text-[10.5px] text-amber-800 dark:text-amber-200 font-semibold">
                    CORPS p. 40 Marginal Auto-Hit:
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingRiskCheck(null)}
                    className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                  >
                    Accept Auto-Graze / Half
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRiskRoll}
                    className="px-2 py-0.5 text-[10.5px] font-bold border border-amber-600 bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                    title="Voluntarily roll 1d10 at Diff = Eff Skill + 1 (≤9): 1–7 Solid Full Hit, 8 Half, 9 Graze, 10 Miss"
                  >
                    Risk 1d10 Roll for Solid Hit (≤9)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Combatants List */}
          {visibleCombatants.length === 0 ? (
            <div className="p-4 border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] text-center text-[11px] text-[var(--ink-muted)] space-y-1">
              <div>
                Click <strong>Start Combat</strong> to run with your full party, selected members, or solo — or add combatants below.
              </div>
              <div className="text-[10.5px]">
                Tip: Discord players can also start &amp; run combat with <code>/corps combat</code> (start, go, ki, dodge, next) and <code>/corps init</code>.
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-0.5">
              {visibleCombatants.map((c) => {
                const isActingNow =
                  rawState.phase === 'in_progress' &&
                  c.status !== 'dead' &&
                  c.status !== 'unconscious' &&
                  c.status !== 'fled' &&
                  c.nextActionSegment === rawState.currentSegment;
                const editable = canEditCombatant(c);
                const def = computeCombatantDefenses(c);
                const multiPen = computeMultiActionDiffPenalty(c.actionsTakenThisTurn);
                const aimB = computeAimBonus(c.aimSeconds);
                const expanded = expandedId === c.id;

                return (
                  <div
                    key={c.id}
                    className={`border p-2 space-y-1.5 ${
                      isActingNow
                        ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
                        : c.hiddenFromPlayers
                          ? 'border-purple-500/60 bg-purple-500/5'
                          : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    {/* Main Combatant Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 text-[11px] font-mono-num font-bold border ${
                            isActingNow
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                          }`}
                          title={`Starting Init ${c.initiative} · Next Action Segment: ${c.nextActionSegment ?? 'Done'}`}
                        >
                          Seg {c.nextActionSegment ?? '—'}
                        </span>
                        <span className={`px-1 py-0 text-[9.5px] font-bold uppercase border ${ROLE_BADGE[c.role]}`}>
                          {c.role}
                        </span>
                        {c.hiddenFromPlayers && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0 text-[9.5px] font-bold border border-purple-500/60 bg-purple-500/20 text-purple-700 dark:text-purple-200">
                            <EyeOff className="w-2.5 h-2.5" /> GM HIDDEN
                          </span>
                        )}
                        <strong className={`text-xs ${c.status === 'dead' ? 'line-through opacity-60' : ''}`}>
                          {c.name}
                        </strong>
                        {isActingNow && (
                          <span className="px-1.5 py-0 text-[9.5px] font-bold uppercase bg-emerald-600 text-white">
                            ACTS NOW
                          </span>
                        )}
                        <span className={`px-1.5 py-0 text-[9.5px] font-bold uppercase border ${STATUS_BADGE[c.status]}`}>
                          {c.status}
                        </span>
                        <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                          Def <strong>{def.effectiveBaseDef}/{def.modifiedDef}</strong>
                          {c.gatheringKiSegments > 0 && (
                            <span className="ml-1 text-orange-600 dark:text-orange-400 font-bold">
                              · Ki +{c.gatheringKiSegments}/{computeGatheringKiCap(c)} STR
                            </span>
                          )}
                          {aimB > 0 && (
                            <span className="ml-1 text-sky-600 dark:text-sky-400 font-bold">
                              · Aim −{aimB}
                            </span>
                          )}
                          {multiPen > 0 && (
                            <span className="ml-1 text-amber-700 dark:text-amber-300 font-bold">
                              · +{multiPen} Multi
                            </span>
                          )}
                          {c.freeCarryOverBlock && (
                            <span
                              title="Carried over from ending last round on a Block: next Block has 0 penalty & 0 multi-action penalty!"
                              className="ml-1 px-1 py-0 text-[9.5px] border border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold"
                            >
                              FREE BLOCK
                            </span>
                          )}
                          {c.holdingAction && (
                            <span
                              title="Holding action (or holdable maneuver like Block / Gather Ki / Aim) — grants +2 Init next round if last action"
                              className="ml-1 text-emerald-700 dark:text-emerald-300 font-bold"
                            >
                              · HELD
                            </span>
                          )}
                          {(c.nl > 0 || c.lt > 0 || c.imp > 0) && (
                            <span className="ml-1 text-[var(--danger)]">
                              · NL {c.nl} / LT {c.lt} / Imp {c.imp}
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Quick Action Buttons */}
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        {editable && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCombatantAction(c, 'act')}
                              title="Take action on current segment (schedules next action at Seg − 2, +2 Diff per consecutive action)"
                              className="px-2 py-0.5 text-[10.5px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              Act
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCombatantAction(c, 'block')}
                              title={
                                c.freeCarryOverBlock
                                  ? 'Use your FREE carry-over Block (0 penalty & no multi-action penalty from ending last round blocking!)'
                                  : 'Block / Parry now (if your last action of the round, carries over +2 Init & 1 free penalty-free Block next turn)'
                              }
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10.5px] font-semibold border cursor-pointer ${
                                c.freeCarryOverBlock
                                  ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                                  : c.weaponDefense !== 'none'
                                    ? 'border-sky-500 bg-sky-500/20 text-sky-700 dark:text-sky-200'
                                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-sky-500'
                              }`}
                            >
                              <Shield className="w-3 h-3" /> {c.freeCarryOverBlock ? 'Free Block' : 'Block'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCombatantAction(c, 'ki')}
                              title={`Gather Ki for 1 segment (+1 STR dmg, −1 Base Def; max Skill+2 = ${computeGatheringKiCap(c)}). Counts as held if last action of round.`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10.5px] font-semibold border border-orange-500/60 bg-orange-500/10 text-orange-700 dark:text-orange-300 hover:bg-orange-500/20 cursor-pointer"
                            >
                              <Flame className="w-3 h-3" /> Ki{c.gatheringKiSegments > 0 ? ` (${c.gatheringKiSegments}/${computeGatheringKiCap(c)})` : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCombatantAction(c, 'hold')}
                              title="Hold action (pre-empt later or gain +2 Init next second)"
                              className={`px-1.5 py-0.5 text-[10.5px] font-semibold border cursor-pointer ${
                                c.holdingAction
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                              }`}
                            >
                              Hold
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCombatantAction(c, 'aim')}
                              title="Spend 1 second aiming (+sqrt(sec) accuracy bonus, CORPS p. 65). Counts as held if last action."
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              <Crosshair className="w-3 h-3" /> Aim{c.aimSeconds > 0 ? ` (${c.aimSeconds}s)` : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickCombatCheck(c)}
                              title={`Roll 1d10 CORPS attack/skill check vs Diff ${quickCheckDiff} with all live combat penalties`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10.5px] font-semibold border border-sky-500/60 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                            >
                              <Dices className="w-3 h-3" /> Roll
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : c.id)}
                          className="px-1.5 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {expanded ? 'Hide' : 'Tactics'}
                        </button>
                        {isGmOwner && effectiveSource === 'party' && c.role !== 'pc' && (
                          <button
                            type="button"
                            onClick={() => updateCombatant(c.id, { hiddenFromPlayers: !c.hiddenFromPlayers })}
                            title={c.hiddenFromPlayers ? 'Reveal NPC to players' : 'Hide NPC from players (GM-only)'}
                            className={`p-1 border cursor-pointer ${
                              c.hiddenFromPlayers
                                ? 'border-purple-600 bg-purple-600 text-white'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                            }`}
                          >
                            {c.hiddenFromPlayers ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                        )}
                        {isGmOwner && (
                          <button
                            type="button"
                            onClick={() => removeCombatant(c.id)}
                            title="Remove combatant"
                            className="p-1 text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Opening Skill Selector & Active Condition Badges (always visible for quick awareness) */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {editable ? (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[10px] font-semibold text-[var(--ink-muted)]">Skill:</span>
                          {c.availableSkills && c.availableSkills.length > 0 ? (
                            (() => {
                              const skillOpts: SearchableSelectOption[] = [];
                              if (!c.availableSkills.some((s) => s.name === c.openingSkillName)) {
                                skillOpts.push({
                                  value: c.openingSkillName,
                                  label: c.openingSkillName,
                                  group: 'Selected Skill',
                                  badge: `Lv ${c.openingSkillLevel}`,
                                });
                              }
                              const tierGroupLabel = (t?: CorpsCombatSkillOption['tier']) => {
                                if (t === 'weapon') return 'Drawn Weapon + Skill';
                                if (t === 'primary') return 'Primary Skills';
                                if (t === 'secondary') return 'Secondary Skills';
                                if (t === 'tertiary') return 'Tertiary Skills';
                                return 'Defaults & Attributes';
                              };
                              for (const sk of c.availableSkills) {
                                const initBadge = sk.weaponInitMod
                                  ? ` · Init ${sk.weaponInitMod > 0 ? `+${sk.weaponInitMod}` : sk.weaponInitMod}`
                                  : '';
                                skillOpts.push({
                                  value: sk.name,
                                  label: sk.name,
                                  group: tierGroupLabel(sk.tier),
                                  badge: `Lv ${sk.level}${initBadge}`,
                                  sublabel: [
                                    sk.attr ? `${sk.attr}` : '',
                                    sk.dvSummary
                                      ? (/DV\b/i.test(sk.dvSummary) ? sk.dvSummary : `DV ${sk.dvSummary}`)
                                      : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || undefined,
                                  keywords: `${sk.tier || ''} ${sk.parentSkill || ''} ${sk.weaponName || ''}`,
                                });
                              }
                              return (
                                <SearchableSelect
                                  compact
                                  value={c.openingSkillName}
                                  options={skillOpts}
                                  searchPlaceholder="Search primary, secondary, tertiary skills…"
                                  menuMinWidth={300}
                                  className="w-[210px] sm:w-[240px]"
                                  ariaLabel={`Opening skill for ${c.name}`}
                                  onChange={(val) => {
                                    const picked = c.availableSkills?.find((s) => s.name === val);
                                    if (picked) {
                                      updateCombatant(c.id, {
                                        openingSkillName: picked.name,
                                        openingSkillLevel: picked.level,
                                        weaponInitMod: picked.weaponInitMod ?? c.weaponInitMod,
                                        skillDeclared: true,
                                      });
                                    }
                                  }}
                                />
                              );
                            })()
                          ) : (
                            <input
                              type="text"
                              value={c.openingSkillName}
                              onChange={(e) => updateCombatant(c.id, { openingSkillName: e.target.value, skillDeclared: true })}
                              className="w-32 px-1.5 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                            />
                          )}
                          <label className="inline-flex items-center gap-0.5 font-mono-num" title="Opening Skill Level">
                            <span className="text-[10px] text-[var(--ink-muted)]">Lv</span>
                            <input
                              type="number"
                              value={c.openingSkillLevel}
                              onChange={(e) =>
                                updateCombatant(c.id, {
                                  openingSkillLevel: Number(e.target.value) || 0,
                                  skillDeclared: true,
                                })
                              }
                              className="w-11 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                            />
                          </label>
                          <label className="inline-flex items-center gap-0.5 font-mono-num" title="Weapon Init Modifier">
                            <span className="text-[10px] text-[var(--ink-muted)]">Wpn</span>
                            <input
                              type="number"
                              value={c.weaponInitMod}
                              onChange={(e) => updateCombatant(c.id, { weaponInitMod: Number(e.target.value) || 0 })}
                              className="w-11 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => updateCombatant(c.id, { readying: !c.readying })}
                            title="Readying weapon/item (−2 Initiative, CORPS p. 42)"
                            className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                              c.readying
                                ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200 font-bold'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                            }`}
                          >
                            Ready −2
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCombatant(c.id, { heldBonus: !c.heldBonus })}
                            title="Held action / Surprise (+2 Initiative, CORPS p. 43)"
                            className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                              c.heldBonus
                                ? 'border-emerald-600 bg-emerald-600/20 text-emerald-800 dark:text-emerald-200 font-bold'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                            }`}
                          >
                            Held/Surp +2
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10.5px] text-[var(--ink-muted)]">
                          {c.openingSkillName} (Init {c.initiative})
                        </span>
                      )}

                      {/* Active Combat Conditions & Trauma Chips (so everyone sees how hurt someone is!) */}
                      {c.turnShock && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0 text-[10px] font-bold bg-[var(--warn)] text-white">
                          <Zap className="w-2.5 h-2.5" /> SHOCK{c.turnShockValue ? ` ${c.turnShockValue}` : ''}
                        </span>
                      )}
                      {c.bleeding && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0 text-[10px] font-bold bg-[var(--danger)] text-white">
                          <Droplets className="w-2.5 h-2.5" /> BLEEDING
                        </span>
                      )}
                      {(c.conditions || []).map((cond) => (
                        <span
                          key={cond.id}
                          title={cond.note || cond.label}
                          className="inline-flex items-center gap-1 px-1.5 py-0 text-[10px] font-bold border border-red-500/60 bg-red-500/15 text-red-700 dark:text-red-300"
                        >
                          {cond.label}
                          {cond.penalty ? ` (−${cond.penalty})` : ''}
                          {typeof cond.remainingSec === 'number' ? ` · ${cond.remainingSec}s` : ''}
                        </span>
                      ))}
                    </div>

                    {/* Expanded CORPS Tactical Panel (Defense, Stance, Arc, Ki, Conditions, Composer, Stun/Shock) */}
                    {expanded && (
                      <div className="pt-2 mt-1 border-t border-[var(--border-line)] space-y-2.5 text-[11px]">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          {/* Column 1: Variable Dodge, Active Defenses Queue & Stance/Arc */}
                          <div className="space-y-1.5">
                            <div className="font-bold text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                              <Shield className="w-3 h-3 text-[var(--accent)]" /> Defenses &amp; Maneuvers (pp. 53–60)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <SearchableSelect
                                compact
                                showSearch={false}
                                disabled={!editable}
                                value={c.defenseMode}
                                menuMinWidth={240}
                                ariaLabel="Evasive defense mode"
                                options={[
                                  { value: 'none', label: 'No Evasive Def', sublabel: 'Normal Base Defense (AGL Apt)' },
                                  { value: 'dodge', label: 'Dodge (Variable)', badge: `0..${c.baseDefense}`, sublabel: 'Allocate up to AGL Apt; carries until AGL Seg' },
                                  { value: 'martial_dodge', label: 'Martial Dodge', badge: `0..${Math.max(c.baseDefense, c.dodgeSkill)}`, sublabel: 'Allocate up to Dodge Skill (AGL Apt vs ranged)' },
                                  { value: 'retreat', label: 'Retreat', badge: `AGL ${c.aglAttr}`, sublabel: 'Full AGL Base Def; −AGL Apt to attacks' },
                                ]}
                                onChange={(val) => {
                                  const modeVal = val as CorpsCombatDefenseMode;
                                  const maxAlloc =
                                    modeVal === 'martial_dodge'
                                      ? Math.max(c.baseDefense, c.dodgeSkill)
                                      : modeVal === 'dodge'
                                        ? c.baseDefense
                                        : 0;
                                  updateCombatant(c.id, {
                                    defenseMode: modeVal,
                                    dodgeAllocated: maxAlloc,
                                    retreatActive: modeVal === 'retreat',
                                    dodgeCarriedOver: false,
                                    ...(modeVal !== 'none' ? { lastActionKind: 'dodge', holdingAction: true } : {}),
                                  });
                                }}
                              />
                              {(c.defenseMode === 'dodge' || c.defenseMode === 'martial_dodge') && (
                                <label className="inline-flex items-center gap-1 font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                  <span className="text-[10px] text-[var(--ink-muted)]">Dodge Pts</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={c.defenseMode === 'martial_dodge' ? Math.max(c.baseDefense, c.dodgeSkill) : c.baseDefense}
                                    disabled={!editable}
                                    value={c.dodgeAllocated ?? (c.defenseMode === 'martial_dodge' ? Math.max(c.baseDefense, c.dodgeSkill) : c.baseDefense)}
                                    onChange={(e) =>
                                      updateCombatant(c.id, {
                                        dodgeAllocated: Math.max(0, Number(e.target.value) || 0),
                                        dodgeCarriedOver: false,
                                      })
                                    }
                                    className="w-10 text-center bg-transparent focus:outline-none"
                                  />
                                  <span className="text-[10px] text-[var(--accent)]">
                                    →+{def.dodgeEffectiveBonus}
                                  </span>
                                </label>
                              )}
                            </div>

                            {/* Active Defenses Stack (Blocks, Parries, Called Blocks) */}
                            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5 space-y-1">
                              <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-[var(--ink-muted)]">
                                <span>Active Blocks / Parries ({(c.activeDefenses || []).length})</span>
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={newDefComboFlag}
                                    onChange={(e) => setNewDefComboFlag(e.target.checked)}
                                  />
                                  <span>Combo (−1)</span>
                                </label>
                              </div>
                              <div className="flex flex-wrap items-center gap-1">
                                <button
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => handleAddActiveDefense(c, 'block', newDefComboFlag)}
                                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                                >
                                  + Block
                                </button>
                                <button
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => handleAddActiveDefense(c, 'parry', newDefComboFlag)}
                                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                                >
                                  + Parry
                                </button>
                                <select
                                  value={newDefCalledLoc}
                                  onChange={(e) => setNewDefCalledLoc(e.target.value)}
                                  className="px-1 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                                >
                                  <option value="head">Head</option>
                                  <option value="torso">Torso</option>
                                  <option value="abdomen">Abdomen</option>
                                  <option value="rArm">R.Arm</option>
                                  <option value="lArm">L.Arm</option>
                                  <option value="rLeg">R.Leg</option>
                                  <option value="lLeg">L.Leg</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => handleAddActiveDefense(c, 'called_block', newDefComboFlag, newDefCalledLoc)}
                                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                                >
                                  + Called
                                </button>
                              </div>
                              {(c.activeDefenses || []).length > 0 && (
                                <div className="space-y-0.5 pt-0.5">
                                  {(c.activeDefenses || []).map((ad) => {
                                    const bInfo = computeActiveDefenseBonus(ad);
                                    return (
                                      <div
                                        key={ad.id}
                                        className="flex items-center justify-between gap-1 px-1.5 py-0.5 bg-[var(--bg-well)] text-[10px] font-mono-num"
                                      >
                                        <span className="truncate">
                                          {bInfo.note}
                                          {ad.carriedOver ? ' [Carry]' : ''}
                                        </span>
                                        {editable && (
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveActiveDefense(c, ad.id)}
                                            className="text-[var(--danger)] hover:underline cursor-pointer shrink-0"
                                          >
                                            ×
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <SearchableSelect
                                compact
                                showSearch={false}
                                disabled={!editable}
                                value={c.stance}
                                menuMinWidth={240}
                                ariaLabel="Combat stance"
                                options={(Object.keys(CORPS_STANCE_META) as CorpsCombatStance[]).map((st) => ({
                                  value: st,
                                  label: `Stance: ${CORPS_STANCE_META[st].label}`,
                                  badge: CORPS_STANCE_META[st].toHitTargetMod ? `+${CORPS_STANCE_META[st].toHitTargetMod} Diff` : undefined,
                                  sublabel: CORPS_STANCE_META[st].moveNote,
                                }))}
                                onChange={(val) => updateCombatant(c.id, { stance: val as CorpsCombatStance })}
                              />
                              <SearchableSelect
                                compact
                                showSearch={false}
                                disabled={!editable}
                                value={c.arc}
                                menuMinWidth={240}
                                ariaLabel="Firing or attack arc"
                                options={(Object.keys(CORPS_ARC_MODS) as CorpsCombatArc[]).map((ak) => ({
                                  value: ak,
                                  label: CORPS_ARC_MODS[ak].label,
                                  badge: CORPS_ARC_MODS[ak].initMod ? `${CORPS_ARC_MODS[ak].initMod} Init` : '+0 Init',
                                }))}
                                onChange={(val) => updateCombatant(c.id, { arc: val as CorpsCombatArc })}
                              />
                            </div>
                            <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                              {def.summary}
                              {c.dodgeCarriedOver && c.dodgeExpirySegment !== null && (
                                <span className="ml-1 text-[var(--accent)]">
                                  · Dodge expires Seg {c.dodgeExpirySegment}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Column 2: Ki, Aim, Status, Manual Shock & Stun Roller */}
                          <div className="space-y-1.5">
                            <div className="font-bold text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                              Ki, Aim, Status, Shock &amp; Stun
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <div className="inline-flex items-center gap-1 font-mono-num">
                                <span>Status</span>
                                <SearchableSelect
                                  compact
                                  showSearch={false}
                                  disabled={!editable}
                                  value={c.status}
                                  menuMinWidth={160}
                                  className="w-[115px]"
                                  ariaLabel="Combatant status"
                                  options={STATUS_OPTIONS.map((st) => ({
                                    value: st,
                                    label: st.toUpperCase(),
                                  }))}
                                  onChange={(val) =>
                                    updateCombatant(c.id, { status: val as CorpsCombatStatus })
                                  }
                                />
                              </div>
                              <label
                                className="inline-flex items-center gap-0.5 font-mono-num"
                                title={`Gathering Ki segments (theoretical max = Skill + 2 = ${computeGatheringKiCap(c)})`}
                              >
                                <span>Ki</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={computeGatheringKiCap(c)}
                                  disabled={!editable}
                                  value={c.gatheringKiSegments}
                                  onChange={(e) => {
                                    const cap = computeGatheringKiCap(c);
                                    updateCombatant(c.id, {
                                      gatheringKiSegments: Math.min(cap, Math.max(0, Number(e.target.value) || 0)),
                                    });
                                  }}
                                  className="w-11 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                />
                                <span className="text-[10px] text-[var(--ink-muted)]">/{computeGatheringKiCap(c)}</span>
                              </label>
                              <label className="inline-flex items-center gap-0.5 font-mono-num" title="Aim seconds">
                                <span>Aim(s)</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={60}
                                  disabled={!editable}
                                  value={c.aimSeconds}
                                  onChange={(e) =>
                                    updateCombatant(c.id, { aimSeconds: Math.max(0, Number(e.target.value) || 0) })
                                  }
                                  className="w-10 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                />
                              </label>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
                              <label className="inline-flex items-center gap-0.5">
                                <span>Imp</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={20}
                                  disabled={!editable}
                                  value={c.impairmentPenalty}
                                  onChange={(e) => {
                                    const v = Math.max(0, Number(e.target.value) || 0);
                                    updateCombatant(c.id, { impairmentPenalty: v, imp: v });
                                  }}
                                  className="w-10 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                />
                              </label>
                              <label className="inline-flex items-center gap-0.5">
                                <span>NL</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={99}
                                  disabled={!editable}
                                  value={c.nl}
                                  onChange={(e) => updateCombatant(c.id, { nl: Math.max(0, Number(e.target.value) || 0) })}
                                  className="w-10 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                />
                              </label>
                              <label className="inline-flex items-center gap-0.5">
                                <span>LT</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={99}
                                  disabled={!editable}
                                  value={c.lt}
                                  onChange={(e) => updateCombatant(c.id, { lt: Math.max(0, Number(e.target.value) || 0) })}
                                  className="w-10 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                />
                              </label>
                            </div>

                            {/* Manual Accumulating Shock + Stun Roller (CORPS p. 50) */}
                            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1 font-mono-num">
                                <span className="text-[10px] font-semibold text-[var(--ink-muted)]">Shock:</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={15}
                                  value={manualShockAmt}
                                  onChange={(e) => setManualShockAmt(Math.max(1, Number(e.target.value) || 1))}
                                  className="w-10 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px]"
                                />
                                <button
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => handleAddManualShock(c, manualShockAmt)}
                                  className="px-1.5 py-0.5 text-[10px] font-bold border border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--ink-main)] cursor-pointer"
                                  title="Add accumulating turn shock (CORPS p. 50: highest + count - 1)"
                                >
                                  +Add Shock
                                </button>
                                {c.turnShockValue ? (
                                  <span className="text-[10px] text-[var(--warn)] font-bold">
                                    Total {c.turnShockValue}
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex flex-wrap items-center gap-1 font-mono-num pt-1 border-t border-[var(--border-line)]">
                                <span className="text-[10px] font-semibold text-[var(--ink-muted)]">Stun:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={15}
                                  value={stunDmgInput}
                                  onChange={(e) => setStunDmgInput(Math.max(0, Number(e.target.value) || 0))}
                                  title="Damage after Pain Tolerance"
                                  className="w-10 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px]"
                                />
                                <select
                                  value={stunLocInput}
                                  onChange={(e) => setStunLocInput(e.target.value)}
                                  className="px-1 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                                >
                                  <option value="head">Head/Groin</option>
                                  <option value="torso">Torso/Body</option>
                                  <option value="rArm">Arm/Leg</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleRollStunCheck(c)}
                                  className="px-1.5 py-0.5 text-[10px] font-bold border border-amber-600 bg-amber-600/15 text-amber-800 dark:text-amber-200 cursor-pointer"
                                >
                                  Roll Stun (Diff {computeCorpsStunDifficulty(stunDmgInput, stunLocInput).difficulty})
                                </button>
                              </div>
                              {pendingStunResult && pendingStunResult.combatantId === c.id && (
                                <div className="flex flex-wrap items-center gap-1 pt-1 text-[10px]">
                                  <button
                                    type="button"
                                    onClick={() => handleApplyStunDuration(true)}
                                    className="px-1.5 py-0.5 font-bold bg-amber-600 text-white cursor-pointer"
                                  >
                                    Apply: Ends Next Round (RAW)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleApplyStunDuration(false)}
                                    className="px-1.5 py-0.5 font-semibold border border-amber-600 bg-[var(--bg-well)] cursor-pointer"
                                  >
                                    Ends This Round
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingStunResult(null)}
                                    className="px-1 py-0.5 text-[var(--ink-muted)] underline cursor-pointer"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Column 3: Combat Conditions Toggle Grid */}
                          <div className="space-y-1.5">
                            <div className="font-bold text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                              Combat Conditions (visible to squad)
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {CORPS_CONDITION_PRESETS.map((preset) => {
                                const active = (c.conditions || []).some((x) => x.kind === preset.kind);
                                return (
                                  <button
                                    key={preset.kind}
                                    type="button"
                                    disabled={!editable}
                                    onClick={() => handleToggleCondition(c, preset.kind)}
                                    title={preset.note}
                                    className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                                      active
                                        ? 'border-red-600 bg-red-600 text-white font-bold'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-red-500'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Tactical Action & Isolated 2-Action Combination Composer */}
                        {editable && (
                          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[10.5px] uppercase tracking-wider text-[var(--accent)]">
                                  Tactical Action / Combination Composer
                                </span>
                                <div className="inline-flex border border-[var(--border-line)]">
                                  <button
                                    type="button"
                                    onClick={() => setComposerMode('single')}
                                    className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                      composerMode === 'single'
                                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                        : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                                    }`}
                                  >
                                    Single Action
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setComposerMode('combo')}
                                    className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                      composerMode === 'combo'
                                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                        : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                                    }`}
                                    title="CORPS p. 58: 2 isolated actions simultaneously at +1 Diff each (including Blocks/Parries)"
                                  >
                                    2-Slot Combo (+1 Diff each)
                                  </button>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleExecuteTacticalAction(c)}
                                className="px-2.5 py-1 text-[10.5px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                {composerMode === 'combo' ? 'Execute Simultaneous Combo' : 'Resolve Tactical Action'}
                              </button>
                            </div>

                            <div className={`grid gap-2 ${composerMode === 'combo' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                              {([1, ...(composerMode === 'combo' ? [2] : [])] as Array<1 | 2>).map((slotNum) => {
                                const isS1 = slotNum === 1;
                                const sKind = isS1 ? slot1Kind : slot2Kind;
                                const setSKind = isS1 ? setSlot1Kind : setSlot2Kind;
                                const sTargetId = isS1 ? slot1TargetId : slot2TargetId;
                                const setSTargetId = isS1 ? setSlot1TargetId : setSlot2TargetId;
                                const sDefId = isS1 ? slot1DefenseId : slot2DefenseId;
                                const setSDefId = isS1 ? setSlot1DefenseId : setSlot2DefenseId;
                                const sHitLoc = isS1 ? slot1HitLoc : slot2HitLoc;
                                const setSHitLoc = isS1 ? setSlot1HitLoc : setSlot2HitLoc;
                                const sModus = isS1 ? slot1Modus : slot2Modus;
                                const setSModus = isS1 ? setSlot1Modus : setSlot2Modus;
                                const sLimb = isS1 ? slot1Limb : slot2Limb;
                                const setSLimb = isS1 ? setSlot1Limb : setSlot2Limb;
                                const sMisc = isS1 ? slot1MiscDiff : slot2MiscDiff;
                                const setSMisc = isS1 ? setSlot1MiscDiff : setSlot2MiscDiff;
                                const sDv = isS1 ? slot1Dv : slot2Dv;
                                const setSDv = isS1 ? setSlot1Dv : setSlot2Dv;
                                const sDmgClass = isS1 ? slot1DmgClass : slot2DmgClass;
                                const setSDmgClass = isS1 ? setSlot1DmgClass : setSlot2DmgClass;
                                const sUnarmed = isS1 ? slot1Unarmed : slot2Unarmed;
                                const setSUnarmed = isS1 ? setSlot1Unarmed : setSlot2Unarmed;

                                const targetObj = visibleCombatants.find((x) => x.id === sTargetId);
                                const targetDefs = targetObj?.activeDefenses || [];
                                const pickedOpt = c.availableSkills?.find((s) => s.name === c.openingSkillName);
                                const limbCat: CorpsActionLimbCategory =
                                  sKind !== 'attack'
                                    ? sKind === 'parry' && pickedOpt?.twoHandedCapable
                                      ? 'block_weapon_2h'
                                      : 'block_unarmed'
                                    : sUnarmed
                                      ? 'punch_melee_1h'
                                      : pickedOpt?.twoHandedCapable
                                        ? 'weapon_2h'
                                        : 'punch_melee_1h';
                                const limbChoices = [
                                  ...getAvailableLimbsForAction(limbCat),
                                  ...(sKind === 'attack' && sUnarmed
                                    ? [
                                        { limb: 'rLeg' as CorpsLimbChoice, label: 'Right Leg (Kick)' },
                                        { limb: 'lLeg' as CorpsLimbChoice, label: 'Left Leg (Kick)' },
                                      ]
                                    : []),
                                ];
                                const limbHurt = shouldPromptHurtLimb(c.locImp, limbCat);
                                const offHandFlag = isOffHandLimb(sLimb, c.handedness);
                                const offPenPreview = computeOffHandPenalty(
                                  sKind !== 'attack' ? 'block' : sUnarmed ? 'unarmed' : 'weapon',
                                  offHandFlag,
                                  c.ambidexterityOffset ?? 0
                                );

                                return (
                                  <div
                                    key={slotNum}
                                    className="border border-[var(--border-line)] bg-[var(--bg-well)] p-1.5 space-y-1.5"
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {composerMode === 'combo' && (
                                        <span className="font-bold text-[10px] uppercase text-[var(--accent)]">
                                          Slot {slotNum}
                                        </span>
                                      )}
                                      <select
                                        value={sKind}
                                        onChange={(e) => setSKind(e.target.value as 'attack' | 'block' | 'parry' | 'called_block')}
                                        className="px-1 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] font-semibold"
                                      >
                                        <option value="attack">Attack</option>
                                        <option value="block">Block</option>
                                        <option value="parry">Parry</option>
                                        <option value="called_block">Called Block</option>
                                      </select>

                                      <select
                                        value={sLimb}
                                        onChange={(e) => setSLimb(e.target.value as CorpsLimbChoice)}
                                        title={limbHurt ? 'Hurt limb detected! Choose which limb to use.' : 'Limb used (affects impairment & off-hand penalty)'}
                                        className={`px-1 py-0.5 text-[10.5px] border bg-[var(--bg-surface)] ${
                                          limbHurt ? 'border-amber-500 font-semibold' : 'border-[var(--border-line)]'
                                        }`}
                                      >
                                        {limbChoices.map((lc) => (
                                          <option key={lc.limb} value={lc.limb}>
                                            {lc.label}
                                          </option>
                                        ))}
                                      </select>

                                      <label className="inline-flex items-center gap-0.5 font-mono-num">
                                        <span className="text-[10px] text-[var(--ink-muted)]">±Diff</span>
                                        <input
                                          type="number"
                                          min={-10}
                                          max={15}
                                          value={sMisc}
                                          onChange={(e) => setSMisc(Number(e.target.value) || 0)}
                                          className="w-10 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10.5px]"
                                        />
                                      </label>
                                      {offPenPreview.note && (
                                        <span className="text-[10px] text-amber-700 dark:text-amber-300 font-mono-num">
                                          {offPenPreview.note}
                                        </span>
                                      )}
                                    </div>

                                    {sKind === 'attack' ? (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <select
                                          value={sTargetId}
                                          onChange={(e) => {
                                            setSTargetId(e.target.value);
                                            setSDefId('');
                                          }}
                                          className="px-1 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                        >
                                          <option value="">Target: Diff {quickCheckDiff}</option>
                                          {visibleCombatants
                                            .filter((x) => x.id !== c.id)
                                            .map((t) => (
                                              <option key={t.id} value={t.id}>
                                                vs {t.name} (Def {computeCombatantDefenses(t).effectiveBaseDef}/{computeCombatantDefenses(t).modifiedDef})
                                              </option>
                                            ))}
                                        </select>

                                        {targetObj && targetDefs.length > 0 && (
                                          <select
                                            value={sDefId}
                                            onChange={(e) => setSDefId(e.target.value)}
                                            title="Defender chooses which active Block/Parry to spend against this attack"
                                            className="px-1 py-0.5 text-[10.5px] border border-sky-500 bg-[var(--bg-surface)] font-semibold"
                                          >
                                            <option value="">Best Active Def</option>
                                            <option value="none">No Block (Base Def only)</option>
                                            {targetDefs.map((td) => (
                                              <option key={td.id} value={td.id}>
                                                Use: {computeActiveDefenseBonus(td).note}
                                              </option>
                                            ))}
                                          </select>
                                        )}

                                        <select
                                          value={sHitLoc}
                                          onChange={(e) => setSHitLoc(e.target.value)}
                                          className="px-1 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                        >
                                          <option value="random">Random Loc</option>
                                          <option value="head">Head (+2)</option>
                                          <option value="torso">Torso (+1)</option>
                                          <option value="abdomen">Abdomen (+1)</option>
                                          <option value="rArm">R.Arm (+2)</option>
                                          <option value="lArm">L.Arm (+2)</option>
                                          <option value="rLeg">R.Leg (+2)</option>
                                          <option value="lLeg">L.Leg (+2)</option>
                                        </select>

                                        <select
                                          value={sModus}
                                          onChange={(e) => setSModus(e.target.value as 'swing' | 'thrust' | 'blunt')}
                                          className="px-1 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                        >
                                          <option value="swing">Swing / Cut</option>
                                          <option value="thrust">Thrust / Puncture</option>
                                          <option value="blunt">Blunt / Strike</option>
                                        </select>

                                        <label className="inline-flex items-center gap-0.5 font-mono-num">
                                          <span className="text-[10px] text-[var(--ink-muted)]">DV</span>
                                          <input
                                            type="number"
                                            min={1}
                                            max={30}
                                            value={sDv}
                                            onChange={(e) => setSDv(Math.max(1, Number(e.target.value) || 1))}
                                            className="w-9 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10.5px]"
                                          />
                                        </label>
                                        <select
                                          value={sDmgClass}
                                          onChange={(e) => setSDmgClass(e.target.value as 'L' | 'C' | 'N')}
                                          className="px-1 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                        >
                                          <option value="L">L</option>
                                          <option value="C">C</option>
                                          <option value="N">NL</option>
                                        </select>
                                        <label className="inline-flex items-center gap-1 text-[10px] cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={sUnarmed}
                                            onChange={(e) => setSUnarmed(e.target.checked)}
                                          />
                                          <span>Unarmed</span>
                                        </label>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1.5 text-[10.5px]">
                                        {sKind === 'called_block' && (
                                          <select
                                            value={sHitLoc === 'random' ? 'torso' : sHitLoc}
                                            onChange={(e) => setSHitLoc(e.target.value)}
                                            className="px-1 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)]"
                                          >
                                            <option value="head">Protect Head</option>
                                            <option value="torso">Protect Torso</option>
                                            <option value="abdomen">Protect Abdomen</option>
                                            <option value="rArm">Protect R.Arm</option>
                                            <option value="lArm">Protect L.Arm</option>
                                            <option value="rLeg">Protect R.Leg</option>
                                            <option value="lLeg">Protect L.Leg</option>
                                          </select>
                                        )}
                                        <span className="text-[var(--ink-muted)]">
                                          Queued into Active Defenses{composerMode === 'combo' ? ' with Combo −1 Mod Def' : ''}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Add Combatant + Check Difficulty Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)]">
            <div className="flex flex-wrap items-center gap-1.5 flex-1">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                placeholder="Add enemy / NPC / ally…"
                maxLength={80}
                className="flex-1 min-w-[130px] px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as PartyCombatant['role'])}
                className="px-1.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                <option value="enemy">Enemy</option>
                <option value="npc">NPC</option>
                <option value="ally">Ally</option>
                <option value="pc">PC</option>
              </select>
              <input
                type="text"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                placeholder="Opening skill"
                className="w-28 px-1.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
              <label className="inline-flex items-center gap-1 text-[11px] font-mono-num" title="Opening skill level">
                <span className="text-[var(--ink-muted)]">Lv</span>
                <input
                  type="number"
                  value={newSkillLvl}
                  onChange={(e) => setNewSkillLvl(Number(e.target.value) || 0)}
                  className="w-11 px-1 py-1 text-center border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] font-mono-num" title="Weapon Init mod">
                <span className="text-[var(--ink-muted)]">Wpn</span>
                <input
                  type="number"
                  value={newWeaponInit}
                  onChange={(e) => setNewWeaponInit(Number(e.target.value) || 0)}
                  className="w-11 px-1 py-1 text-center border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
                />
              </label>
              {isGmOwner && effectiveSource === 'party' && (
                <label className="inline-flex items-center gap-1 text-[10.5px] text-purple-700 dark:text-purple-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newHidden}
                    onChange={(e) => setNewHidden(e.target.checked)}
                    className="accent-purple-600"
                  />
                  Hidden
                </label>
              )}
              <button
                type="button"
                onClick={handleAddCustom}
                disabled={!newName.trim()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1 text-[11px] font-mono-num">
                <span className="text-[var(--ink-muted)]">Roll Diff</span>
                <input
                  type="number"
                  min={0}
                  max={25}
                  value={quickCheckDiff}
                  onChange={(e) => setQuickCheckDiff(Math.max(0, Number(e.target.value) || 0))}
                  className="w-11 px-1 py-0.5 text-center border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowLog((v) => !v)}
                className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
              >
                Log ({viewerProjection.visibleLog.length})
              </button>
            </div>
          </div>

          {/* Combat Action Log */}
          {showLog && viewerProjection.visibleLog.length > 0 && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 max-h-36 overflow-y-auto space-y-1 text-[11px] font-mono-num">
              {viewerProjection.visibleLog.slice(0, 20).map((entry) => (
                <div key={entry.id} className="flex items-baseline gap-1.5">
                  <span className="text-[10px] text-[var(--ink-muted)] shrink-0">
                    [S{entry.round}·Seg{entry.segment}]
                  </span>
                  <strong className="shrink-0">{entry.actorName}:</strong>
                  <span className="text-[var(--ink-main)]">{entry.text}</span>
                </div>
              ))}
            </div>
          )}

          {/* Bleeding / Critical Status Footer Alert */}
          {visibleCombatants.some((c) => c.bleeding || c.status === 'unconscious') && (
            <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--danger)]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {visibleCombatants.some((c) => c.bleeding) && (
                <span>
                  Bleeding:{' '}
                  <strong>
                    {visibleCombatants
                      .filter((c) => c.bleeding)
                      .map((c) => c.name)
                      .join(', ')}
                  </strong>
                </span>
              )}
              {visibleCombatants.some((c) => c.status === 'unconscious') && (
                <span>
                  Unconscious:{' '}
                  <strong>
                    {visibleCombatants
                      .filter((c) => c.status === 'unconscious')
                      .map((c) => c.name)
                      .join(', ')}
                  </strong>
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
