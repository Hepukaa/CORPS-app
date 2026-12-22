import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ChevronLeft,
  ChevronRight,
  Dices,
  Droplets,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Square,
  Swords,
  Trash2,
  Users,
  Zap,
} from 'lucide-react';
import {
  NpcEncounterEntry,
  PartyCombatTrackerState,
  PartyCombatant,
  SharedCharacterSnapshot,
  makeSafeId,
  savePartyCombatState,
  sendPartyChatMessage,
} from '../lib/storage';
import { parseSharedCharacterPayload } from './LiveCharacterViewerModal';
import { computeMemberDamageSummary } from './PartyCollaborationPanels';

interface PartyCombatTrackerPanelProps {
  user: User | null;
  activePartyCode: string | null;
  partyMembers: SharedCharacterSnapshot[];
  partyCombatState: PartyCombatTrackerState | null;
  encounterNpcs: NpcEncounterEntry[];
  onNotify: (msg: string) => void;
}

const ROLE_BADGE: Record<PartyCombatant['role'], string> = {
  pc: 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  ally: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  enemy: 'border-red-500/50 bg-red-500/15 text-red-700 dark:text-red-300',
  npc: 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300',
};

const STATUS_OPTIONS: PartyCombatant['status'][] = ['active', 'stunned', 'down', 'dead', 'fled'];

const LOCAL_COMBAT_KEY = 'corps_local_combat_tracker_v1';

function loadLocalCombat(): PartyCombatTrackerState {
  try {
    const raw = localStorage.getItem(LOCAL_COMBAT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.combatants)) return parsed as PartyCombatTrackerState;
    }
  } catch {
    // ignore
  }
  return {
    id: 'current',
    partyId: 'local',
    active: false,
    round: 1,
    turnIndex: 0,
    announceInChat: true,
    combatants: [],
    updatedByUid: '',
    updatedByName: 'GM',
    updatedAtMs: 0,
  };
}

export const PartyCombatTrackerPanel: React.FC<PartyCombatTrackerPanelProps> = ({
  user,
  activePartyCode,
  partyMembers,
  partyCombatState,
  encounterNpcs,
  onNotify,
}) => {
  const [localState, setLocalState] = useState<PartyCombatTrackerState>(loadLocalCombat);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<PartyCombatant['role']>('enemy');
  const [newInitMod, setNewInitMod] = useState(5);
  const [syncing, setSyncing] = useState(false);

  const state: PartyCombatTrackerState = activePartyCode && partyCombatState ? partyCombatState : localState;

  useEffect(() => {
    if (!activePartyCode) {
      try {
        localStorage.setItem(LOCAL_COMBAT_KEY, JSON.stringify(localState));
      } catch {
        // ignore
      }
    }
  }, [activePartyCode, localState]);

  const commitState = async (
    updater: (prev: PartyCombatTrackerState) => PartyCombatTrackerState,
    chatAnnouncement?: string
  ) => {
    const next = updater(state);
    setLocalState(next);
    if (activePartyCode && user) {
      setSyncing(true);
      try {
        await savePartyCombatState(activePartyCode, {
          active: next.active,
          round: next.round,
          turnIndex: next.turnIndex,
          announceInChat: next.announceInChat,
          combatants: next.combatants,
          updatedByUid: user.uid,
          updatedByName: user.displayName || user.email?.split('@')[0] || 'GM',
        });
        if (chatAnnouncement && next.announceInChat) {
          await sendPartyChatMessage(activePartyCode, {
            senderUid: user.uid,
            senderName: user.displayName || user.email?.split('@')[0] || 'GM',
            text: chatAnnouncement,
            kind: 'system',
          }).catch(() => {});
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to sync combat tracker.');
      } finally {
        setSyncing(false);
      }
    }
  };

  const handleImportParty = () => {
    if (partyMembers.length === 0) {
      onNotify('No party characters linked to import.');
      return;
    }
    const existingCharIds = new Set(state.combatants.map((c) => c.charId).filter(Boolean));
    const additions: PartyCombatant[] = [];
    for (const snap of partyMembers) {
      if (existingCharIds.has(snap.id)) continue;
      const ch = parseSharedCharacterPayload(snap);
      const dmg = ch ? computeMemberDamageSummary(ch) : null;
      let initMod = 5;
      if (ch && 'attrs' in ch && ch.attrs && typeof (ch.attrs as Record<string, unknown>).AWR === 'number') {
        initMod = Math.round(Number((ch.attrs as Record<string, number>).AWR) || 5);
      } else if (ch && 'attrs' in ch && ch.attrs && typeof (ch.attrs as Record<string, { base?: number }>).INT?.base === 'number') {
        initMod = Math.round(Number((ch.attrs as Record<string, { base?: number }>).INT.base) || 10);
      }
      additions.push({
        id: makeSafeId('cbt'),
        name: snap.name || 'Operative',
        role: 'pc',
        initiative: initMod,
        initMod,
        ownerUid: snap.ownerId,
        charId: snap.id,
        status: 'active',
        nl: dmg?.totalNl || 0,
        lt: dmg?.totalLt || 0,
        imp: dmg?.maxImp || 0,
        turnShock: false,
        bleeding: Boolean(dmg && dmg.activeBleeders > 0),
        notes: snap.ownerName ? `Player: ${snap.ownerName}` : '',
      });
    }
    if (additions.length === 0) {
      onNotify('All linked party characters are already in the turn tracker.');
      return;
    }
    void commitState((prev) => ({
      ...prev,
      combatants: [...prev.combatants, ...additions],
    }));
    onNotify(`Imported ${additions.length} party character${additions.length === 1 ? '' : 's'} into Combat Tracker.`);
  };

  const handleImportEncounterNpcs = () => {
    const activeNpcs = encounterNpcs.filter((n) => n.status !== 'dead' && n.status !== 'fled');
    if (activeNpcs.length === 0) {
      onNotify('No active NPCs in the current encounter to import.');
      return;
    }
    const existingNames = new Set(state.combatants.map((c) => c.name.toLowerCase()));
    const additions: PartyCombatant[] = [];
    for (const n of activeNpcs) {
      if (existingNames.has(n.name.toLowerCase())) continue;
      const initMod = Math.round(Number(n.attrs.AWR || n.attrs.AGL || 5));
      additions.push({
        id: makeSafeId('cbt'),
        name: n.name,
        role: n.role === 'ally' ? 'ally' : n.role === 'npc' ? 'npc' : 'enemy',
        initiative: initMod,
        initMod,
        status: n.status === 'unconscious' ? 'down' : n.status === 'stunned' ? 'stunned' : 'active',
        nl: n.nlDamage || 0,
        lt: n.ltDamage || 0,
        imp: n.impairment || 0,
        turnShock: false,
        bleeding: Boolean(n.bleedingNote?.trim()),
        notes: n.weaponSummary || n.archetype || '',
      });
    }
    if (additions.length === 0) {
      onNotify('All active encounter NPCs are already in the turn tracker.');
      return;
    }
    void commitState((prev) => ({
      ...prev,
      combatants: [...prev.combatants, ...additions],
    }));
    onNotify(`Imported ${additions.length} encounter NPC${additions.length === 1 ? '' : 's'}.`);
  };

  const handleAddCustom = () => {
    const name = newName.trim();
    if (!name) return;
    const entry: PartyCombatant = {
      id: makeSafeId('cbt'),
      name,
      role: newRole,
      initiative: newInitMod,
      initMod: newInitMod,
      status: 'active',
      nl: 0,
      lt: 0,
      imp: 0,
      turnShock: false,
      bleeding: false,
      notes: '',
    };
    setNewName('');
    void commitState((prev) => ({ ...prev, combatants: [...prev.combatants, entry] }));
  };

  const handleRollAllInitiative = () => {
    if (state.combatants.length === 0) return;
    const rolled = state.combatants
      .map((c) => ({
        ...c,
        initiative: c.initMod + (Math.floor(Math.random() * 10) + 1),
      }))
      .sort((a, b) => b.initiative - a.initiative || b.initMod - a.initMod);
    const first = rolled[0];
    void commitState(
      (prev) => ({
        ...prev,
        active: true,
        round: 1,
        turnIndex: 0,
        combatants: rolled,
      }),
      first ? `⚔️ **Combat Started (Round 1)** — Top Initiative: **${first.name}** (Init ${first.initiative})` : undefined
    );
    onNotify('Rolled 1d10 + Init Mod for all combatants and sorted descending.');
  };

  const handleSortOnly = () => {
    void commitState((prev) => ({
      ...prev,
      combatants: [...prev.combatants].sort((a, b) => b.initiative - a.initiative || b.initMod - a.initMod),
      turnIndex: 0,
    }));
  };

  const handleStepTurn = (delta: 1 | -1) => {
    const list = state.combatants;
    if (list.length === 0) return;
    let nextIdx = state.turnIndex + delta;
    let nextRound = state.round;
    let wrappedRound = false;
    if (nextIdx >= list.length) {
      nextIdx = 0;
      nextRound += 1;
      wrappedRound = true;
    } else if (nextIdx < 0) {
      nextIdx = list.length - 1;
      nextRound = Math.max(1, nextRound - 1);
    }

    // Clear turnShock on the combatant whose turn just ended when stepping forward
    const nextCombatants = list.map((c, i) => {
      if (delta === 1 && i === state.turnIndex && c.turnShock) {
        return { ...c, turnShock: false };
      }
      return c;
    });
    const activeTarget = nextCombatants[nextIdx];
    const alerts: string[] = [];
    if (activeTarget?.bleeding) alerts.push('BLEEDING');
    if (activeTarget?.turnShock) alerts.push('TURN SHOCK');
    if (activeTarget?.status !== 'active') alerts.push(activeTarget.status.toUpperCase());
    const alertTag = alerts.length > 0 ? ` [${alerts.join(' · ')}]` : '';
    const mentionTag = activeTarget?.role === 'pc' ? `@${activeTarget.name}` : activeTarget?.name;

    void commitState(
      (prev) => ({
        ...prev,
        active: true,
        round: nextRound,
        turnIndex: nextIdx,
        combatants: nextCombatants,
      }),
      activeTarget
        ? `${wrappedRound ? `🔔 **Round ${nextRound}** — ` : `▶️ **R${nextRound}** `}Turn: **${mentionTag}** (Init ${activeTarget.initiative})${alertTag}`
        : undefined
    );
  };

  const updateCombatant = (id: string, patch: Partial<PartyCombatant>) => {
    void commitState((prev) => ({
      ...prev,
      combatants: prev.combatants.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const removeCombatant = (id: string) => {
    void commitState((prev) => {
      const nextList = prev.combatants.filter((c) => c.id !== id);
      return {
        ...prev,
        combatants: nextList,
        turnIndex: Math.min(prev.turnIndex, Math.max(0, nextList.length - 1)),
      };
    });
  };

  const currentCombatant = state.combatants[state.turnIndex] || null;

  return (
    <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
        <div className="flex items-center gap-2 min-w-0">
          <Swords className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h3 className="text-sm font-bold text-[var(--ink-main)]">
            Live Initiative &amp; Combat Turn Tracker
          </h3>
          {activePartyCode && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-bold border border-emerald-600/50 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
              <Radio className={`w-3 h-3 ${state.active ? 'animate-pulse' : ''}`} />
              Party Synced{syncing ? '…' : ''}
            </span>
          )}
          <span className="px-1.5 py-0.5 text-[10.5px] font-mono-num font-bold border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]">
            Round {state.round}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {activePartyCode && (
            <label className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)] cursor-pointer mr-1">
              <input
                type="checkbox"
                checked={state.announceInChat}
                onChange={(e) =>
                  void commitState((prev) => ({ ...prev, announceInChat: e.target.checked }))
                }
                className="accent-[var(--accent)]"
              />
              Post turns to chat
            </label>
          )}
          <button
            type="button"
            onClick={handleImportParty}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Users className="w-3 h-3" />
            + Party ({partyMembers.length})
          </button>
          <button
            type="button"
            onClick={handleImportEncounterNpcs}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
          >
            + Encounter NPCs ({encounterNpcs.length})
          </button>
          <button
            type="button"
            onClick={handleRollAllInitiative}
            disabled={state.combatants.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            <Dices className="w-3.5 h-3.5" />
            Roll All Init
          </button>
          <button
            type="button"
            onClick={handleSortOnly}
            disabled={state.combatants.length === 0}
            title="Sort descending by current Initiative without re-rolling"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
          >
            <ArrowDownWideNarrow className="w-3.5 h-3.5" />
            Sort
          </button>
        </div>
      </div>

      {/* Active Turn Banner + Step Controls */}
      {state.combatants.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 border border-[var(--accent)] bg-[var(--accent-soft)]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
              {state.active ? 'Active Turn' : 'Ready'}
            </span>
            {currentCombatant && (
              <>
                <strong className="text-sm text-[var(--ink-main)] truncate">
                  {currentCombatant.name}
                </strong>
                <span className="font-mono-num text-[11px] px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)]">
                  Init {currentCombatant.initiative}
                </span>
                {currentCombatant.bleeding && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold bg-[var(--danger)] text-white">
                    <Droplets className="w-3 h-3" /> BLEED CHECK
                  </span>
                )}
                {currentCombatant.turnShock && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold bg-[var(--warn)] text-white">
                    <Zap className="w-3 h-3" /> TURN SHOCK
                  </span>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleStepTurn(-1)}
              className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => handleStepTurn(1)}
              className="inline-flex items-center gap-0.5 px-2.5 py-1 text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
            >
              Next Turn
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                void commitState((prev) => ({
                  ...prev,
                  active: !prev.active,
                }))
              }
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
            >
              {state.active ? <Square className="w-3 h-3 text-[var(--danger)]" /> : <Play className="w-3 h-3 text-emerald-600" />}
              {state.active ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() =>
                void commitState((prev) => ({
                  ...prev,
                  active: false,
                  round: 1,
                  turnIndex: 0,
                  combatants: [],
                }))
              }
              title="Clear all combatants and reset to Round 1"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] text-[var(--danger)] bg-[var(--bg-surface)] hover:border-[var(--danger)] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Combatants List */}
      {state.combatants.length === 0 ? (
        <div className="p-4 border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] text-center text-[11px] text-[var(--ink-muted)]">
          Import linked Party characters and Encounter NPCs above, or add a combatant below, then click <strong>Roll All Init</strong>.
        </div>
      ) : (
        <div className="space-y-1 max-h-[340px] overflow-y-auto pr-0.5">
          {state.combatants.map((c, idx) => {
            const isCurrent = state.active && idx === state.turnIndex;
            return (
              <div
                key={c.id}
                className={`flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 border ${
                  isCurrent
                    ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => void commitState((prev) => ({ ...prev, active: true, turnIndex: idx }))}
                    title="Jump active turn to this combatant"
                    className={`w-6 h-6 text-[10px] font-mono-num font-bold border cursor-pointer shrink-0 ${
                      isCurrent
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                  <label className="inline-flex items-center gap-0.5 font-mono-num shrink-0" title="Rolled Initiative">
                    <span className="text-[9.5px] text-[var(--ink-muted)]">Init</span>
                    <input
                      type="number"
                      value={c.initiative}
                      onChange={(e) => updateCombatant(c.id, { initiative: Number(e.target.value) || 0 })}
                      className="w-11 px-1 py-0.5 text-center font-bold bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                    />
                  </label>
                  <span className={`px-1 py-0 text-[9.5px] font-bold uppercase border shrink-0 ${ROLE_BADGE[c.role]}`}>
                    {c.role}
                  </span>
                  <span className={`font-bold truncate ${c.status === 'dead' ? 'line-through opacity-60' : ''}`}>
                    {c.name}
                  </span>
                  <span className="text-[10px] font-mono-num text-[var(--ink-muted)] hidden sm:inline">
                    NL {c.nl} · LT {c.lt} · Imp {c.imp}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateCombatant(c.id, { turnShock: !c.turnShock })}
                    title="Toggle Turn Shock (auto-clears after their turn)"
                    className={`px-1.5 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                      c.turnShock
                        ? 'border-[var(--warn)] bg-[var(--warn)] text-white'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                    }`}
                  >
                    Shock
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCombatant(c.id, { bleeding: !c.bleeding })}
                    title="Toggle Bleeding reminder on turn start"
                    className={`px-1.5 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                      c.bleeding
                        ? 'border-[var(--danger)] bg-[var(--danger)] text-white'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                    }`}
                  >
                    Bleed
                  </button>
                  <select
                    value={c.status}
                    onChange={(e) =>
                      updateCombatant(c.id, { status: e.target.value as PartyCombatant['status'] })
                    }
                    className="px-1 py-0.5 text-[10px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeCombatant(c.id)}
                    title="Remove from combat"
                    className="p-1 text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Add Custom Combatant */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[var(--border-line)]">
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
          placeholder="Add combatant name…"
          maxLength={80}
          className="flex-1 min-w-[140px] px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
        />
        <select
          value={newRole}
          onChange={(e) => setNewRole(e.target.value as PartyCombatant['role'])}
          className="px-1.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
        >
          <option value="enemy">Enemy</option>
          <option value="pc">PC</option>
          <option value="ally">Ally</option>
          <option value="npc">NPC</option>
        </select>
        <label className="inline-flex items-center gap-1 text-[11px] font-mono-num">
          <span className="text-[var(--ink-muted)]">Init Mod</span>
          <input
            type="number"
            value={newInitMod}
            onChange={(e) => setNewInitMod(Number(e.target.value) || 0)}
            className="w-12 px-1 py-1 text-center border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs"
          />
        </label>
        <button
          type="button"
          onClick={handleAddCustom}
          disabled={!newName.trim()}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </div>
      {state.combatants.some((c) => c.bleeding) && (
        <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--danger)]">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>
            Active bleeders in combat: {state.combatants.filter((c) => c.bleeding).map((c) => c.name).join(', ')} — remember CORPS bleeding intervals!
          </span>
        </div>
      )}
    </div>
  );
};
