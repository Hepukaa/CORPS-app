import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Cpu,
  Dices,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  STCyberProgram,
  STCyberspaceState,
  STDerived,
  SpaceTimeCharacter,
  createDefaultCyberspaceState,
  makeStId,
} from '../engine/spacetimeMath';
import { calcCyberspaceState } from '../engine/spacetimeRulesEngine';

interface SpaceTimeCyberspacePanelProps {
  character: SpaceTimeCharacter;
  derived: STDerived;
  onUpdateInPlay: (updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter) => void;
  onNotify: (msg: string) => void;
}

const RENEGADE_CYBER_SKILLS = [
  'Infiltration',
  'Neutralization',
  'Confiscation',
  'Misdirection',
  'Attack',
  'Defense',
  'Movement',
];

export const SpaceTimeCyberspacePanel: React.FC<SpaceTimeCyberspacePanelProps> = ({
  character,
  derived,
  onUpdateInPlay,
  onNotify,
}) => {
  const cyb: STCyberspaceState = character.cyberspace || createDefaultCyberspaceState();

  const [newName, setNewName] = useState('ICE-Breaker Program');
  const [newKind, setNewKind] = useState<'skill' | 'program'>('program');
  const [newLevel, setNewLevel] = useState<number>(10);

  // Subtract implant bonus from derived.effectiveAttrs.INT so calcCyberspaceState doesn't double-count it
  const baseEffIntWithoutImplant = Math.max(
    1,
    derived.effectiveAttrs.INT - (cyb.hasBrainImplant ? 2 : 0)
  );
  const calc = useMemo(
    () => calcCyberspaceState(baseEffIntWithoutImplant, cyb),
    [baseEffIntWithoutImplant, cyb]
  );

  const updateCyb = (updater: (prev: STCyberspaceState) => STCyberspaceState) => {
    onUpdateInPlay((prev) => ({
      ...prev,
      cyberspace: updater(prev.cyberspace || createDefaultCyberspaceState()),
    }));
  };

  const handleSyncCyberSkillsFromSheet = () => {
    const sheetCyberSkills = (character.skills || []).filter(
      (s) => /cyberspace|computer/i.test(s.name) && s.level > 0
    );
    if (sheetCyberSkills.length === 0) {
      onNotify('No Cyberspace or Computers skills found on the Main Sheet yet. Add them from the Skill Catalog!');
      return;
    }
    updateCyb((prev) => {
      const existingNames = new Set(prev.programs.map((p) => p.name.toLowerCase()));
      const additions: STCyberProgram[] = [];
      for (const sk of sheetCyberSkills) {
        const clean = sk.name.replace(/\([^)]*\)/g, '').trim();
        if (existingNames.has(clean.toLowerCase())) continue;
        additions.push({
          id: makeStId('cyb'),
          name: clean,
          kind: 'skill',
          level: sk.level,
          active: false,
          degradation: 0,
          uses: 0,
          notes: 'Imported from character sheet',
        });
      }
      return { ...prev, programs: [...prev.programs, ...additions] };
    });
    onNotify('Synced Cyberspace skills from character sheet.');
  };

  const handleAddProgram = () => {
    const name = newName.trim();
    if (!name) return;
    updateCyb((prev) => ({
      ...prev,
      programs: [
        ...prev.programs,
        {
          id: makeStId('cyb'),
          name,
          kind: newKind,
          level: Math.max(1, Math.round(newLevel)),
          active: false,
          degradation: 0,
          uses: 0,
        },
      ],
    }));
    setNewName('');
  };

  const handleDegradeProgram = (prog: STCyberProgram) => {
    const roll = Math.floor(Math.random() * 6) + 1;
    updateCyb((prev) => ({
      ...prev,
      programs: prev.programs.map((p) =>
        p.id !== prog.id
          ? p
          : {
              ...p,
              uses: (p.uses || 0) + 1,
              degradation: (p.degradation || 0) + roll,
            }
      ),
    }));
    onNotify(`${prog.name} repeat-use degradation: -${roll} (1d6)`);
  };

  const handleRepairProgram = (progId: string) => {
    updateCyb((prev) => ({
      ...prev,
      programs: prev.programs.map((p) =>
        p.id !== progId ? p : { ...p, degradation: 0, uses: 0 }
      ),
    }));
    onNotify('Program restored from clean backup (degradation reset to 0).');
  };

  const loadBarPct = Math.min(100, calc.loadPct);

  return (
    <div className="space-y-4">
      {/* Header & Jack-In Hardware Controls */}
      <div className="rounded-xl border border-cyan-500/40 bg-slate-900/90 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
              <Cpu className="w-4 h-4" />
              Cyberspace Deck &amp; Computational Load (Renegade Dreams pp. 27–43)
            </h3>
            <p className="text-[11px] text-slate-400">
              Unencumbered Load = 0.20 × (Effective INT)². Active Load = Σ(level²). Over 100% forces disconnect.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSyncCyberSkillsFromSheet}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] text-cyan-200 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync Sheet Skills
            </button>
            <button
              type="button"
              onClick={() => updateCyb((p) => ({ ...p, jackedIn: !p.jackedIn }))}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                cyb.jackedIn
                  ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-300 text-white shadow'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-300'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {cyb.jackedIn ? 'JACKED IN (LIVE)' : 'JACKED OUT'}
            </button>
          </div>
        </div>

        {/* Hardware Config Row */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <label className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2 cursor-pointer">
            <div>
              <div className="font-semibold text-cyan-200">Brain Implant</div>
              <div className="text-[10px] text-slate-400">+2 INT (always active)</div>
            </div>
            <input
              type="checkbox"
              checked={cyb.hasBrainImplant}
              onChange={(e) => updateCyb((p) => ({ ...p, hasBrainImplant: e.target.checked }))}
              className="w-4 h-4 accent-cyan-500"
            />
          </label>

          <label className="flex flex-col gap-1 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">Cyberdeck Model</span>
            <input
              type="text"
              value={cyb.deckName}
              onChange={(e) => updateCyb((p) => ({ ...p, deckName: e.target.value }))}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
            />
          </label>

          <label className="flex flex-col gap-1 bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              Deck INT (adds when Jacked In)
            </span>
            <input
              type="number"
              min={0}
              max={40}
              value={cyb.deckInt}
              onChange={(e) => updateCyb((p) => ({ ...p, deckInt: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 font-mono text-xs text-cyan-200"
            />
          </label>

          <div className="bg-slate-950/80 border border-cyan-500/30 rounded-lg px-3 py-2 flex flex-col justify-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Effective Cyber INT</div>
            <div className="text-lg font-mono font-bold text-cyan-300">
              {calc.effectiveCyberInt}{' '}
              <span className="text-[11px] font-normal text-slate-400">
                ({calc.baseInt}{calc.implantBonus ? ' +2 imp' : ''}{calc.deckBonus ? ` +${calc.deckBonus} deck` : ''})
              </span>
            </div>
            <div className="text-[10px] text-slate-400">
              INT Apt (Simultaneous Cap): <strong className="text-cyan-200">{calc.cyberIntApt}</strong>
            </div>
          </div>
        </div>

        {/* Computational Load Meter & Mental Speed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 rounded-lg bg-slate-950/85 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">Computational Load</span>
              <span className="font-mono">
                <strong className={calc.disconnected ? 'text-red-400' : calc.severeOverload ? 'text-amber-300' : 'text-cyan-300'}>
                  {calc.activeLoad}
                </strong>{' '}
                / {calc.maxLoad} ({calc.loadPct}%) · Free ≤ {calc.unencumberedLoad}
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-800 overflow-hidden relative">
              {/* 20% Unencumbered Marker */}
              <div className="absolute top-0 bottom-0 left-[20%] w-0.5 bg-emerald-400/70 z-10" title="20% Unencumbered Threshold" />
              {/* 90% Severe Overload Marker */}
              <div className="absolute top-0 bottom-0 left-[90%] w-0.5 bg-rose-400/80 z-10" title="90% (-80% Mental Speed)" />
              <div
                className={`h-full transition-all ${
                  calc.disconnected
                    ? 'bg-red-600'
                    : calc.severeOverload
                      ? 'bg-rose-500'
                      : calc.loadPct > 20
                        ? 'bg-amber-500'
                        : 'bg-cyan-500'
                }`}
                style={{ width: `${loadBarPct}%` }}
              />
            </div>

            {calc.disconnected && (
              <div className="rounded bg-red-950/70 border border-red-500/70 px-2.5 py-1.5 text-xs text-red-200 flex items-center gap-2 font-semibold">
                <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" />
                LOAD EXCEEDS 100% ({calc.loadPct}%) — FORCED DISCONNECT FROM CYBERSPACE!
              </div>
            )}
            {calc.severeOverload && (
              <div className="rounded bg-rose-950/60 border border-rose-500/60 px-2.5 py-1.5 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                90–100% Overload: Mental Speed reduced by -80% (to {calc.mentalSpeedEff})!
              </div>
            )}
            {calc.simultaneousOverBy > 0 && (
              <div className="rounded bg-amber-950/50 border border-amber-500/50 px-2.5 py-1.5 text-xs text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                Simultaneous Cap Exceeded ({calc.activeCount} active vs {calc.simultaneousCap} INT Apt):{' '}
                <strong>{calc.simultaneousPenalty}</strong> penalty to all active cyberspace actions!
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-lg bg-slate-950/85 border border-slate-800 p-3 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Effective Mental Speed</span>
              <span className="text-base font-mono font-bold text-cyan-300">
                {calc.mentalSpeedEff}{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  (Base {calc.mentalSpeedBase}
                  {calc.mentalSpeedPenalty > 0 ? ` - ${calc.mentalSpeedPenalty}` : ''})
                </span>
              </span>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 mb-1">
                Mental Action Phases (Off-Phase {calc.mentalOffPhaseMod})
              </div>
              <div className="grid grid-cols-10 gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((ph) => {
                  const has = calc.mentalPhases.includes(ph);
                  return (
                    <div
                      key={ph}
                      className={`text-center py-0.5 rounded font-mono text-[10px] border ${
                        has
                          ? 'bg-cyan-900/60 border-cyan-400/60 text-cyan-100 font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-600'
                      }`}
                    >
                      {ph}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Active Programs & Cyberspace Specializations */}
      <div className="rounded-xl border border-slate-700/80 bg-slate-900/85 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            Active Skills &amp; Programs (Load = Level² · Degradation -1d6 / repeat use)
          </h4>
          <div className="flex flex-wrap items-center gap-1">
            {RENEGADE_CYBER_SKILLS.map((sk) => {
              const exists = cyb.programs.some((p) => p.name.toLowerCase().includes(sk.toLowerCase()));
              return (
                <button
                  key={sk}
                  type="button"
                  disabled={exists}
                  onClick={() =>
                    updateCyb((prev) => ({
                      ...prev,
                      programs: [
                        ...prev.programs,
                        { id: makeStId('cyb'), name: sk, kind: 'skill', level: 10, active: false, degradation: 0, uses: 0 },
                      ],
                    }))
                  }
                  className="px-2 py-0.5 rounded text-[10px] border border-slate-700 bg-slate-950 text-cyan-300 hover:bg-slate-800 disabled:opacity-35"
                >
                  + {sk}
                </button>
              );
            })}
          </div>
        </div>

        {/* Add Custom Program Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
          <input
            type="text"
            placeholder="Program or Skill name..."
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="sm:col-span-5 bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
          />
          <select
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as 'skill' | 'program')}
            className="sm:col-span-3 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-slate-200"
          >
            <option value="program">Program (degrades -1d6)</option>
            <option value="skill">Cyberspace Skill</option>
          </select>
          <input
            type="number"
            min={1}
            max={40}
            value={newLevel}
            onChange={(e) => setNewLevel(Math.max(1, parseInt(e.target.value, 10) || 1))}
            className="sm:col-span-2 bg-slate-950 border border-slate-700 rounded px-2 py-1.5 font-mono text-cyan-200"
          />
          <button
            type="button"
            onClick={handleAddProgram}
            className="sm:col-span-2 rounded bg-cyan-700 hover:bg-cyan-600 text-white font-semibold flex items-center justify-center gap-1 py-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-700 text-[10px] uppercase text-slate-400">
                <th className="text-center py-1.5 px-1">Run</th>
                <th className="text-left py-1.5 px-2">Skill / Program</th>
                <th className="text-center py-1.5 px-1">Type</th>
                <th className="text-center py-1.5 px-1">Base Lvl</th>
                <th className="text-center py-1.5 px-1">Degrad.</th>
                <th className="text-center py-1.5 px-1">Eff Lvl</th>
                <th className="text-center py-1.5 px-1">Load (L²)</th>
                <th className="text-right py-1.5 px-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(cyb.programs || []).map((prog) => {
                const effLvl = Math.max(0, prog.level - (prog.degradation || 0));
                const load = effLvl * effLvl;
                return (
                  <tr
                    key={prog.id}
                    className={`border-b border-slate-800/70 ${prog.active ? 'bg-cyan-950/25' : ''}`}
                  >
                    <td className="py-1.5 px-1 text-center">
                      <input
                        type="checkbox"
                        checked={prog.active}
                        onChange={(e) =>
                          updateCyb((prev) => ({
                            ...prev,
                            programs: prev.programs.map((p) =>
                              p.id === prog.id ? { ...p, active: e.target.checked } : p
                            ),
                          }))
                        }
                        className="accent-cyan-500 w-4 h-4"
                      />
                    </td>
                    <td className="py-1.5 px-2 font-semibold text-slate-100">{prog.name}</td>
                    <td className="py-1.5 px-1 text-center">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded border ${
                          prog.kind === 'program'
                            ? 'bg-purple-950/60 border-purple-500/40 text-purple-200'
                            : 'bg-cyan-950/60 border-cyan-500/40 text-cyan-200'
                        }`}
                      >
                        {prog.kind}
                      </span>
                    </td>
                    <td className="py-1.5 px-1 text-center">
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={prog.level}
                        onChange={(e) => {
                          const v = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCyb((prev) => ({
                            ...prev,
                            programs: prev.programs.map((p) =>
                              p.id === prog.id ? { ...p, level: v } : p
                            ),
                          }));
                        }}
                        className="w-14 bg-slate-950 border border-slate-700 rounded px-1 py-0.5 text-center font-mono text-slate-200"
                      />
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono text-rose-300">
                      {prog.degradation ? `-${prog.degradation} (${prog.uses}x)` : '0'}
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono font-bold text-cyan-200">
                      {effLvl}
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono text-amber-200">
                      {prog.active ? load : <span className="text-slate-600">{load}</span>}
                    </td>
                    <td className="py-1.5 px-2 text-right whitespace-nowrap space-x-1">
                      {prog.kind === 'program' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDegradeProgram(prog)}
                            className="px-1.5 py-0.5 rounded bg-rose-900/50 hover:bg-rose-800/60 border border-rose-500/40 text-rose-200 text-[10px]"
                            title="Roll -1d6 repeat-use degradation"
                          >
                            <Dices className="w-3 h-3 inline mr-0.5" />-1d6
                          </button>
                          {prog.degradation > 0 && (
                            <button
                              type="button"
                              onClick={() => handleRepairProgram(prog.id)}
                              className="px-1.5 py-0.5 rounded bg-emerald-900/40 hover:bg-emerald-800/50 border border-emerald-500/40 text-emerald-200 text-[10px]"
                              title="Restore clean backup"
                            >
                              Reset
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updateCyb((prev) => ({
                            ...prev,
                            programs: prev.programs.filter((p) => p.id !== prog.id),
                          }))
                        }
                        className="text-slate-500 hover:text-rose-400 p-0.5 align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
