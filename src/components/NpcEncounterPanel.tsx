import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  Copy,
  Dices,
  HardDrive,
  MapPin,
  Plus,
  Shield,
  Skull,
  Swords,
  Trash2,
  Users,
} from 'lucide-react';
import {
  NpcEncounterEntry,
  NpcEncounterGroup,
  NpcSkillLine,
  PartyCombatTrackerState,
  SharedCharacterSnapshot,
  makeSafeId,
} from '../lib/storage';
import { CompactNumInput } from './FormFields';
import { PartyCombatTrackerPanel } from './PartyCombatTrackerPanel';

interface NpcEncounterPanelProps {
  user: User | null;
  activePartyCode?: string | null;
  partyOwnerUid?: string | null;
  partyMembers?: SharedCharacterSnapshot[];
  partyCombatState?: PartyCombatTrackerState | null;
  onAdvanceCombatClockSeconds?: (seconds: number, summary?: string) => void;
  encounters: NpcEncounterGroup[];
  onSaveEncounter: (group: NpcEncounterGroup, mode: 'local' | 'cloud') => Promise<void>;
  onDeleteEncounter: (group: NpcEncounterGroup) => Promise<void>;
  onQuickRoll: (req: { label: string; level: number }) => void;
  onSendTokenToHexMap?: (token: {
    label: string;
    shortTag: string;
    color: string;
    size?: number;
    moveM?: number;
    note?: string;
    kind: 'character' | 'npc' | 'item';
  }) => void;
  onNotify: (msg: string) => void;
}

const ROLE_META: Record<
  NpcEncounterEntry['role'],
  { label: string; badge: string; defaultColor: string }
> = {
  enemy: {
    label: 'Enemy',
    badge: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40',
    defaultColor: '#dc2626',
  },
  npc: {
    label: 'NPC',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
    defaultColor: '#d97706',
  },
  ally: {
    label: 'Ally',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
    defaultColor: '#059669',
  },
};

const STATUS_META: Record<
  NpcEncounterEntry['status'],
  { label: string; cls: string }
> = {
  active: { label: 'Active', cls: 'text-[var(--ok)] border-[var(--ok)]/40 bg-[var(--ok)]/10' },
  stunned: { label: 'Stunned', cls: 'text-amber-600 dark:text-amber-400 border-amber-500/40 bg-amber-500/10' },
  unconscious: { label: 'KO / Down', cls: 'text-orange-600 dark:text-orange-400 border-orange-500/40 bg-orange-500/10' },
  dead: { label: 'Dead', cls: 'text-[var(--danger)] border-[var(--danger)]/40 bg-[var(--danger)]/10' },
  fled: { label: 'Fled', cls: 'text-[var(--ink-muted)] border-[var(--border-line)] bg-[var(--bg-well)]' },
};

const ATTR_LIST: Array<keyof NpcEncounterEntry['attrs']> = [
  'STR',
  'AGL',
  'AWR',
  'WIL',
  'HLT',
  'PWR',
];

const NPC_PRESETS: Array<{
  key: string;
  label: string;
  build: () => Omit<NpcEncounterEntry, 'id'>;
}> = [
  {
    key: 'thug',
    label: 'Street Thug',
    build: () => ({
      name: 'Street Thug',
      role: 'enemy',
      archetype: 'Ganger / Enforcer',
      attrs: { STR: 5, AGL: 5, AWR: 4, WIL: 4, HLT: 5, PWR: 0 },
      skills: [
        { name: 'Handgun', level: 5 },
        { name: 'Brawling', level: 6 },
        { name: 'Streetwise', level: 5 },
      ],
      armorSummary: 'Leather Jacket (AV 2 torso/arms)',
      weaponSummary: '9mm Pistol (DV 4P, Rng 25m) / Knife (DV 3S)',
      nlDamage: 0,
      ltDamage: 0,
      impairment: 0,
      bleedingNote: '',
      status: 'active',
      moveM: 6,
      size: 0,
      color: '#dc2626',
      notes: 'Fights aggressively in groups; flees if heavily impaired.',
    }),
  },
  {
    key: 'guard',
    label: 'Security Guard',
    build: () => ({
      name: 'Corp Security',
      role: 'enemy',
      archetype: 'Site Patrol',
      attrs: { STR: 5, AGL: 5, AWR: 6, WIL: 5, HLT: 5, PWR: 0 },
      skills: [
        { name: 'Rifle / SMG', level: 6 },
        { name: 'Handgun', level: 6 },
        { name: 'Observation', level: 6 },
        { name: 'Comms', level: 5 },
      ],
      armorSummary: 'Kevlar Vest + Helmet (AV 5 torso/head)',
      weaponSummary: 'SMG (DV 5P, RoF 3/10) + Stun Baton',
      nlDamage: 0,
      ltDamage: 0,
      impairment: 0,
      bleedingNote: '',
      status: 'active',
      moveM: 6,
      size: 0,
      color: '#b91c1c',
      notes: 'Calls backup on round 1 if alarm is not jammed.',
    }),
  },
  {
    key: 'merc',
    label: 'Veteran Merc',
    build: () => ({
      name: 'Veteran Mercenary',
      role: 'enemy',
      archetype: 'Tactical Specialist',
      attrs: { STR: 6, AGL: 7, AWR: 7, WIL: 6, HLT: 6, PWR: 0 },
      skills: [
        { name: 'Assault Rifle', level: 8 },
        { name: 'Tactics', level: 7 },
        { name: 'Stealth', level: 6 },
        { name: 'First Aid', level: 5 },
      ],
      armorSummary: 'Tactical Plate Carrier (AV 8 torso, AV 4 limbs)',
      weaponSummary: '5.56 Carbine (DV 7P, Rng 120m) + Frag Grenade',
      nlDamage: 0,
      ltDamage: 0,
      impairment: 0,
      bleedingNote: '',
      status: 'active',
      moveM: 7,
      size: 0,
      color: '#991b1b',
      notes: 'Uses cover, suppresses lanes, prioritizes medics & heavy weapons.',
    }),
  },
  {
    key: 'medic',
    label: 'Allied Medic',
    build: () => ({
      name: 'Field Medic',
      role: 'ally',
      archetype: 'Trauma Specialist',
      attrs: { STR: 4, AGL: 5, AWR: 7, WIL: 6, HLT: 5, PWR: 0 },
      skills: [
        { name: 'Medicine / Surgery', level: 8 },
        { name: 'First Aid', level: 9 },
        { name: 'Handgun', level: 5 },
      ],
      armorSummary: 'Light Ballistic Vest (AV 4 torso)',
      weaponSummary: 'Trauma Kit + Compact 9mm Sidearm',
      nlDamage: 0,
      ltDamage: 0,
      impairment: 0,
      bleedingNote: '',
      status: 'active',
      moveM: 6,
      size: 0,
      color: '#059669',
      notes: 'Carries bandages, clotting agents, and suture pack.',
    }),
  },
  {
    key: 'civilian',
    label: 'Civilian / Contact',
    build: () => ({
      name: 'Civilian Contact',
      role: 'npc',
      archetype: 'Bystander / Informant',
      attrs: { STR: 4, AGL: 4, AWR: 5, WIL: 4, HLT: 4, PWR: 0 },
      skills: [
        { name: 'Persuasion', level: 6 },
        { name: 'Local Knowledge', level: 7 },
      ],
      armorSummary: 'Unarmored (AV 0)',
      weaponSummary: 'None / Improvised',
      nlDamage: 0,
      ltDamage: 0,
      impairment: 0,
      bleedingNote: '',
      status: 'active',
      moveM: 5,
      size: 0,
      color: '#d97706',
      notes: 'Non-combatant; seeks cover immediately during gunfire.',
    }),
  },
  {
    key: 'drone',
    label: 'Security Drone',
    build: () => ({
      name: 'Hover Turret Drone',
      role: 'enemy',
      archetype: 'Automated Hardware',
      attrs: { STR: 3, AGL: 7, AWR: 8, WIL: 10, HLT: 5, PWR: 0 },
      skills: [
        { name: 'Targeting / Gunnery', level: 7 },
        { name: 'Sensors / Recon', level: 8 },
      ],
      armorSummary: 'Composite Shell (AV 6 all)',
      weaponSummary: 'Mounted PDW (DV 5P, RoF 5, IR Sensor)',
      nlDamage: 0,
      ltDamage: 0,
      impairment: 0,
      bleedingNote: '',
      status: 'active',
      moveM: 12,
      size: -2,
      color: '#7c3aed',
      notes: 'Immune to bleeding/pain; disabled at 10 LT.',
    }),
  },
];

function makeBlankEncounter(ownerId: string): NpcEncounterGroup {
  const now = Date.now();
  return {
    id: makeSafeId('enc'),
    ownerId,
    name: 'New Encounter',
    notes: '',
    entries: [],
    storage: 'local',
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export const NpcEncounterPanel: React.FC<NpcEncounterPanelProps> = ({
  user,
  activePartyCode = null,
  partyOwnerUid = null,
  partyMembers = [],
  partyCombatState = null,
  onAdvanceCombatClockSeconds,
  encounters,
  onSaveEncounter,
  onDeleteEncounter,
  onQuickRoll,
  onSendTokenToHexMap,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string>('');
  const [draft, setDraft] = useState<NpcEncounterGroup>(() =>
    encounters[0] ? encounters[0] : makeBlankEncounter(user?.uid || 'local')
  );
  const [roleFilter, setRoleFilter] = useState<'all' | 'enemy' | 'npc' | 'ally'>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteEnc, setConfirmDeleteEnc] = useState(false);

  // Sync selected encounter when external list loads or changes
  useEffect(() => {
    if (!selectedId && encounters.length > 0) {
      setSelectedId(encounters[0].id);
      setDraft(encounters[0]);
    }
  }, [encounters, selectedId]);

  useEffect(() => {
    if (!confirmDeleteEnc) return;
    const t = window.setTimeout(() => setConfirmDeleteEnc(false), 3200);
    return () => window.clearTimeout(t);
  }, [confirmDeleteEnc]);

  const selectEncounter = (enc: NpcEncounterGroup) => {
    setSelectedId(enc.id);
    setDraft(enc);
    setConfirmDeleteEnc(false);
  };

  const handleNewEncounter = () => {
    const fresh = makeBlankEncounter(user?.uid || 'local');
    setSelectedId(fresh.id);
    setDraft(fresh);
    setConfirmDeleteEnc(false);
  };

  const addEntry = (presetKey?: string) => {
    const preset = NPC_PRESETS.find((p) => p.key === presetKey);
    const base: Omit<NpcEncounterEntry, 'id'> = preset
      ? preset.build()
      : {
          name: `NPC #${draft.entries.length + 1}`,
          role: 'enemy',
          archetype: '',
          attrs: { STR: 5, AGL: 5, AWR: 5, WIL: 5, HLT: 5, PWR: 0 },
          skills: [{ name: 'Primary Skill', level: 5 }],
          armorSummary: '',
          weaponSummary: '',
          nlDamage: 0,
          ltDamage: 0,
          impairment: 0,
          bleedingNote: '',
          status: 'active',
          moveM: 6,
          size: 0,
          color: '#dc2626',
          notes: '',
        };
    // Auto-number duplicates nicely (e.g. Street Thug #2)
    const sameBase = draft.entries.filter(
      (e) => e.name.replace(/\s+#\d+$/, '').toLowerCase() === base.name.toLowerCase()
    ).length;
    const name = sameBase > 0 ? `${base.name} #${sameBase + 1}` : base.name;
    const entry: NpcEncounterEntry = { id: makeSafeId('npc'), ...base, name };
    setDraft((prev) => ({
      ...prev,
      entries: [entry, ...prev.entries],
      updatedAtMs: Date.now(),
    }));
  };

  const updateEntry = (entryId: string, patch: Partial<NpcEncounterEntry>) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e)),
      updatedAtMs: Date.now(),
    }));
  };

  const duplicateEntry = (entry: NpcEncounterEntry) => {
    const cleanRoot = entry.name.replace(/\s+#\d+$/, '');
    const count = draft.entries.filter(
      (e) => e.name.replace(/\s+#\d+$/, '').toLowerCase() === cleanRoot.toLowerCase()
    ).length;
    const clone: NpcEncounterEntry = {
      ...entry,
      id: makeSafeId('npc'),
      name: `${cleanRoot} #${count + 1}`,
      nlDamage: 0,
      ltDamage: 0,
      impairment: 0,
      bleedingNote: '',
      status: 'active',
      skills: entry.skills.map((s) => ({ ...s })),
      attrs: { ...entry.attrs },
    };
    setDraft((prev) => ({
      ...prev,
      entries: [clone, ...prev.entries],
      updatedAtMs: Date.now(),
    }));
  };

  const removeEntry = (entryId: string) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== entryId),
      updatedAtMs: Date.now(),
    }));
  };

  const addSkillLine = (entryId: string) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.id === entryId
          ? { ...e, skills: [...e.skills, { name: 'Skill', level: 5 }] }
          : e
      ),
    }));
  };

  const updateSkillLine = (
    entryId: string,
    idx: number,
    patch: Partial<NpcSkillLine>
  ) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.id === entryId
          ? {
              ...e,
              skills: e.skills.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
            }
          : e
      ),
    }));
  };

  const removeSkillLine = (entryId: string, idx: number) => {
    setDraft((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.id === entryId
          ? { ...e, skills: e.skills.filter((_, i) => i !== idx) }
          : e
      ),
    }));
  };

  const handleSave = async (mode: 'local' | 'cloud') => {
    setBusy(true);
    try {
      await onSaveEncounter({ ...draft, updatedAtMs: Date.now() }, mode);
      setSelectedId(draft.id);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCurrent = async () => {
    const existing = encounters.find((e) => e.id === draft.id);
    if (!existing) {
      handleNewEncounter();
      return;
    }
    if (!confirmDeleteEnc) {
      setConfirmDeleteEnc(true);
      return;
    }
    setBusy(true);
    try {
      await onDeleteEncounter(existing);
      const remaining = encounters.filter((e) => e.id !== existing.id);
      if (remaining.length > 0) {
        selectEncounter(remaining[0]);
      } else {
        handleNewEncounter();
      }
    } finally {
      setBusy(false);
      setConfirmDeleteEnc(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return draft.entries.filter((e) => {
      if (roleFilter !== 'all' && e.role !== roleFilter) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        e.archetype.toLowerCase().includes(q) ||
        e.weaponSummary.toLowerCase().includes(q) ||
        e.armorSummary.toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q) ||
        e.skills.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [draft.entries, roleFilter, search]);

  const counts = useMemo(() => {
    let enemy = 0;
    let npc = 0;
    let ally = 0;
    let active = 0;
    for (const e of draft.entries) {
      if (e.role === 'enemy') enemy++;
      else if (e.role === 'npc') npc++;
      else ally++;
      if (e.status === 'active') active++;
    }
    return { enemy, npc, ally, active };
  }, [draft.entries]);

  return (
    <div className="space-y-4">
      {/* Live Initiative & Combat Turn Tracker */}
      <PartyCombatTrackerPanel
        user={user}
        activePartyCode={activePartyCode}
        partyOwnerUid={partyOwnerUid}
        partyMembers={partyMembers}
        partyCombatState={partyCombatState}
        encounterNpcs={draft.entries}
        onAdvanceCombatClockSeconds={onAdvanceCombatClockSeconds}
        onNotify={onNotify}
      />

      {/* Header & Encounter Selector Bar */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--ink-main)] flex items-center gap-2">
              <Skull className="w-4 h-4 text-[var(--accent)]" />
              Simplified NPCs &amp; Enemies Tracker
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
              Fast combat statblocks without full AP/SP bookkeeping. Roll attributes/skills directly or drop tokens onto the Hex Map.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleNewEncounter}
              className="px-2.5 py-1 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              New Encounter
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave('local')}
              className="px-2.5 py-1 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)] cursor-pointer flex items-center gap-1 disabled:opacity-50"
            >
              <HardDrive className="w-3.5 h-3.5" />
              Save Local
            </button>
            <button
              type="button"
              disabled={busy || !user}
              onClick={() => void handleSave('cloud')}
              title={user ? 'Sync encounter to your cloud account' : 'Sign in with Google to save to cloud'}
              className="px-2.5 py-1 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer flex items-center gap-1 disabled:opacity-50"
            >
              <Cloud className="w-3.5 h-3.5" />
              Save Cloud
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDeleteCurrent()}
              className={`px-2 py-1 text-xs font-medium border cursor-pointer flex items-center gap-1 ${
                confirmDeleteEnc
                  ? 'border-[var(--danger)] bg-[var(--danger)] text-white'
                  : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--danger)] hover:bg-[var(--danger)]/10'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              {confirmDeleteEnc ? 'Confirm Delete' : 'Delete'}
            </button>
          </div>
        </div>

        {/* Saved Encounter Chips */}
        {encounters.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-line)]">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mr-1">
              Saved Encounters ({encounters.length}):
            </span>
            {encounters.map((enc) => {
              const isSel = enc.id === draft.id;
              return (
                <button
                  key={enc.id}
                  type="button"
                  onClick={() => selectEncounter(enc)}
                  className={`px-2 py-0.5 text-xs border cursor-pointer flex items-center gap-1.5 ${
                    isSel
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span>{enc.name}</span>
                  <span className="text-[10px] opacity-80 font-mono-num">
                    ({enc.entries.length})
                  </span>
                  {enc.storage === 'cloud' && <Cloud className="w-3 h-3 opacity-80" />}
                </button>
              );
            })}
          </div>
        )}

        {/* Encounter Name & Notes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-[var(--border-line)]">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold mb-1">
              Encounter / Roster Name
            </label>
            <input
              type="text"
              value={draft.name}
              onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Warehouse Ambush"
              className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold mb-1">
              Scene / GM Notes
            </label>
            <input
              type="text"
              value={draft.notes}
              onChange={(e) => setDraft((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Lighting, reinforcements, initiative notes, objectives..."
              className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]"
            />
          </div>
        </div>
      </div>

      {/* Add Archetype Bar + Filter Bar */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] mr-1">
            Quick Add:
          </span>
          <button
            type="button"
            onClick={() => addEntry()}
            className="px-2.5 py-1 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Blank NPC
          </button>
          {NPC_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => addEntry(p.key)}
              className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              + {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)]">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['all', `All (${draft.entries.length})`],
                ['enemy', `Enemies (${counts.enemy})`],
                ['npc', `NPCs (${counts.npc})`],
                ['ally', `Allies (${counts.ally})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRoleFilter(k)}
                className={`px-2 py-0.5 text-[11px] border cursor-pointer ${
                  roleFilter === k
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]'
                }`}
              >
                {lbl}
              </button>
            ))}
            <span className="text-[11px] font-mono-num text-[var(--ink-muted)] ml-2">
              Active: <strong className="text-[var(--ink-main)]">{counts.active}</strong>
            </span>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter NPCs, weapons, skills..."
            className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] w-full sm:w-56"
          />
        </div>
      </div>

      {/* NPC / Enemy Cards */}
      {filteredEntries.length === 0 ? (
        <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--ink-muted)]">
          <Users className="w-7 h-7 mx-auto mb-2 opacity-50" />
          No NPCs or enemies in this encounter yet. Click <strong>Blank NPC</strong> or a quick archetype above to add one.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filteredEntries.map((entry) => {
            const roleMeta = ROLE_META[entry.role];
            const statusMeta = STATUS_META[entry.status];
            return (
              <div
                key={entry.id}
                className={`border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5 ${
                  entry.status === 'dead' || entry.status === 'fled' ? 'opacity-70' : ''
                }`}
              >
                {/* Top Identity Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <input
                      type="color"
                      value={entry.color || roleMeta.defaultColor}
                      onChange={(e) => updateEntry(entry.id, { color: e.target.value })}
                      title="Token Color"
                      className="w-6 h-6 border border-[var(--border-line)] bg-transparent cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={entry.name}
                      onChange={(e) => updateEntry(entry.id, { name: e.target.value })}
                      className="font-bold text-sm bg-transparent border-b border-transparent focus:border-[var(--accent)] text-[var(--ink-main)] min-w-0 flex-1 outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <select
                      value={entry.role}
                      onChange={(e) => {
                        const r = e.target.value as NpcEncounterEntry['role'];
                        updateEntry(entry.id, { role: r, color: ROLE_META[r].defaultColor });
                      }}
                      className={`px-1.5 py-0.5 text-[11px] font-semibold border cursor-pointer ${roleMeta.badge}`}
                    >
                      <option value="enemy">Enemy</option>
                      <option value="npc">NPC</option>
                      <option value="ally">Ally</option>
                    </select>
                    <select
                      value={entry.status}
                      onChange={(e) =>
                        updateEntry(entry.id, {
                          status: e.target.value as NpcEncounterEntry['status'],
                        })
                      }
                      className={`px-1.5 py-0.5 text-[11px] font-semibold border cursor-pointer ${statusMeta.cls}`}
                    >
                      <option value="active">Active</option>
                      <option value="stunned">Stunned</option>
                      <option value="unconscious">KO / Down</option>
                      <option value="dead">Dead</option>
                      <option value="fled">Fled</option>
                    </select>
                    {onSendTokenToHexMap && (
                      <button
                        type="button"
                        onClick={() => {
                          onSendTokenToHexMap({
                            label: entry.name || 'NPC',
                            shortTag: (entry.name || 'NP').slice(0, 3).toUpperCase(),
                            color: entry.color || roleMeta.defaultColor,
                            size: entry.size,
                            moveM: entry.moveM,
                            note: [
                              entry.weaponSummary,
                              entry.armorSummary,
                              `NL ${entry.nlDamage} / LT ${entry.ltDamage} / Imp -${entry.impairment}`,
                            ]
                              .filter(Boolean)
                              .join(' · '),
                            kind: 'npc',
                          });
                          onNotify(`Sent ${entry.name} to Hex Map`);
                        }}
                        title="Drop this NPC onto the Hex Map"
                        className="p-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => duplicateEntry(entry)}
                      title="Duplicate NPC"
                      className="p-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      title="Remove NPC"
                      className="p-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Archetype, Move, Size */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center text-[11px]">
                  <div className="col-span-2 sm:col-span-6">
                    <input
                      type="text"
                      value={entry.archetype}
                      onChange={(e) => updateEntry(entry.id, { archetype: e.target.value })}
                      placeholder="Role / Archetype..."
                      className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]"
                    />
                  </div>
                  <label className="col-span-1 sm:col-span-3 flex items-center gap-1 text-[var(--ink-muted)]">
                    <span>Move</span>
                    <CompactNumInput
                      value={entry.moveM}
                      onChange={(n) => updateEntry(entry.id, { moveM: n })}
                      className="w-12 px-1 py-0.5 text-center font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]"
                    />
                    <span>m</span>
                  </label>
                  <label className="col-span-1 sm:col-span-3 flex items-center gap-1 text-[var(--ink-muted)]">
                    <span>Size</span>
                    <CompactNumInput
                      value={entry.size}
                      onChange={(n) => updateEntry(entry.id, { size: n })}
                      className="w-12 px-1 py-0.5 text-center font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]"
                    />
                  </label>
                </div>

                {/* 6 Core Attributes with 1-Click Roll */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                  {ATTR_LIST.map((attr) => (
                    <div
                      key={attr}
                      className="border border-[var(--border-line)] bg-[var(--bg-well)] p-1 text-center"
                    >
                      <div className="flex items-center justify-between text-[9px] font-bold text-[var(--ink-muted)]">
                        <span>{attr}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onQuickRoll({
                              label: `${entry.name}: ${attr}`,
                              level: entry.attrs[attr],
                            })
                          }
                          title={`Roll ${entry.name} ${attr} (${entry.attrs[attr]})`}
                          className="text-[var(--accent-sec)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Dices className="w-3 h-3" />
                        </button>
                      </div>
                      <CompactNumInput
                        value={entry.attrs[attr]}
                        onChange={(n) =>
                          updateEntry(entry.id, {
                            attrs: {
                              ...entry.attrs,
                              [attr]: n,
                            },
                          })
                        }
                        className="w-full text-center font-mono-num font-bold text-xs bg-transparent text-[var(--ink-main)] outline-none"
                      />
                    </div>
                  ))}
                </div>

                {/* Damage / Impairment / Bleeding Strip */}
                <div className="grid grid-cols-3 sm:grid-cols-12 gap-1.5 items-center bg-[var(--bg-well)] border border-[var(--border-line)] p-1.5 text-[11px]">
                  <label className="col-span-1 sm:col-span-2 flex flex-col">
                    <span className="text-[9px] uppercase text-[var(--ink-muted)] font-semibold">NL</span>
                    <CompactNumInput
                      min={0}
                      value={entry.nlDamage}
                      onChange={(n) =>
                        updateEntry(entry.id, { nlDamage: Math.max(0, n) })
                      }
                      className="w-full px-1 py-0.5 font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="col-span-1 sm:col-span-2 flex flex-col">
                    <span className="text-[9px] uppercase text-[var(--danger)] font-semibold">LT</span>
                    <CompactNumInput
                      min={0}
                      value={entry.ltDamage}
                      onChange={(n) =>
                        updateEntry(entry.id, { ltDamage: Math.max(0, n) })
                      }
                      className="w-full px-1 py-0.5 font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] font-bold"
                    />
                  </label>
                  <label className="col-span-1 sm:col-span-2 flex flex-col">
                    <span className="text-[9px] uppercase text-amber-600 dark:text-amber-400 font-semibold">Imp</span>
                    <CompactNumInput
                      min={0}
                      value={entry.impairment}
                      onChange={(n) =>
                        updateEntry(entry.id, {
                          impairment: Math.max(0, n),
                        })
                      }
                      className="w-full px-1 py-0.5 font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="col-span-3 sm:col-span-6 flex flex-col">
                    <span className="text-[9px] uppercase text-[var(--ink-muted)] font-semibold">
                      Bleeding / Conditions
                    </span>
                    <input
                      type="text"
                      value={entry.bleedingNote}
                      onChange={(e) => updateEntry(entry.id, { bleedingNote: e.target.value })}
                      placeholder="e.g. Chest 2/min, bandaged"
                      className="w-full px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </label>
                </div>

                {/* Armor & Weapon Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  <div className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1">
                    <Shield className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                    <input
                      type="text"
                      value={entry.armorSummary}
                      onChange={(e) => updateEntry(entry.id, { armorSummary: e.target.value })}
                      placeholder="Armor (AV)..."
                      className="w-full bg-transparent text-[var(--ink-main)] outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1">
                    <Swords className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                    <input
                      type="text"
                      value={entry.weaponSummary}
                      onChange={(e) => updateEntry(entry.id, { weaponSummary: e.target.value })}
                      placeholder="Weapon (DV / Range)..."
                      className="w-full bg-transparent text-[var(--ink-main)] outline-none"
                    />
                  </div>
                </div>

                {/* Compact Skills List */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)]">
                      Key Skills
                    </span>
                    <button
                      type="button"
                      onClick={() => addSkillLine(entry.id)}
                      className="text-[10px] text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      + Add Skill
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {entry.skills.map((sk, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1 border border-[var(--border-line)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[11px]"
                      >
                        <input
                          type="text"
                          value={sk.name}
                          onChange={(e) =>
                            updateSkillLine(entry.id, idx, { name: e.target.value })
                          }
                          className="w-24 bg-transparent text-[var(--ink-main)] outline-none"
                        />
                        <CompactNumInput
                          value={sk.level}
                          onChange={(n) =>
                            updateSkillLine(entry.id, idx, {
                              level: n,
                            })
                          }
                          className="w-9 text-center font-mono-num font-bold border-l border-[var(--border-line)] bg-transparent text-[var(--ink-main)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onQuickRoll({
                              label: `${entry.name}: ${sk.name || 'Skill'}`,
                              level: sk.level,
                            })
                          }
                          title={`Roll ${entry.name} ${sk.name} (Lv ${sk.level})`}
                          className="text-[var(--accent-sec)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Dices className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSkillLine(entry.id, idx)}
                          title="Remove skill"
                          className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Notes */}
                <input
                  type="text"
                  value={entry.notes}
                  onChange={(e) => updateEntry(entry.id, { notes: e.target.value })}
                  placeholder="Tactics, morale, loot, or special notes..."
                  className="w-full px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
