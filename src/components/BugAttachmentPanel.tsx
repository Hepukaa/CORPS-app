import React, { useEffect, useState } from 'react';
import { Bug, Dices, Plus, Trash2, CheckCircle2, Circle, ChevronDown, ChevronRight, Wrench } from 'lucide-react';
import { AttachedBug, BugSeverity, VDS_BUG_TABLES } from '../engine/systemsMath';

interface Props {
  bugs: AttachedBug[];
  onChange: (next: AttachedBug[]) => void;
  defaultTable?: string;
  itemLabel?: string;
  /** If true, starts expanded (e.g., on Crafting & Bugs or AI tabs) */
  defaultOpen?: boolean;
  onSendToCrafting?: () => void;
}

const SEVERITY_OPTS: { id: BugSeverity; label: string; cls: string }[] = [
  { id: 'minor',        label: 'Minor',        cls: 'text-[var(--warn)] border-[var(--warn)] bg-[var(--bg-well)]' },
  { id: 'moderate',     label: 'Moderate',     cls: 'text-[var(--warn)] border-[var(--warn)] bg-[var(--bg-well)]' },
  { id: 'major',        label: 'Major',        cls: 'text-[var(--danger)] border-[var(--danger)] bg-[var(--bg-well)]' },
  { id: 'catastrophic', label: 'Catastrophic', cls: 'text-[var(--danger)] border-[var(--danger)] bg-[var(--bg-well)] font-extrabold' },
];

function inferSeverityFromRoll(rollIdx: number): BugSeverity {
  if (rollIdx >= 9) return 'catastrophic';
  if (rollIdx >= 6) return 'major';
  if (rollIdx >= 3) return 'moderate';
  return 'minor';
}

export const BugAttachmentPanel: React.FC<Props> = ({
  bugs,
  onChange,
  defaultTable,
  itemLabel = 'this item',
  defaultOpen = false,
  onSendToCrafting,
}) => {
  const tableNames = Object.keys(VDS_BUG_TABLES);
  const initialTable = defaultTable && VDS_BUG_TABLES[defaultTable] ? defaultTable : tableNames[0];

  const [open, setOpen] = useState(defaultOpen || bugs.length > 0);
  const [selectedTable, setSelectedTable] = useState(initialTable);
  const [selectedEntryIdx, setSelectedEntryIdx] = useState(0);
  const [customText, setCustomText] = useState('');
  const [customSeverity, setCustomSeverity] = useState<BugSeverity>('moderate');
  const [lastRolled, setLastRolled] = useState<string | null>(null);

  useEffect(() => {
    if (defaultTable && VDS_BUG_TABLES[defaultTable]) {
      setSelectedTable(defaultTable);
      setSelectedEntryIdx(0);
    }
  }, [defaultTable]);

  useEffect(() => {
    if (bugs.length > 0) setOpen(true);
  }, [bugs.length]);

  const entries = VDS_BUG_TABLES[selectedTable] || [];
  const activeCount = bugs.filter((b) => !b.fixed).length;
  const fixedCount = bugs.length - activeCount;

  const makeId = () => `bug_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const attachBug = (table: string, text: string, severity: BugSeverity) => {
    const clean = text.trim();
    if (!clean) return;
    const next: AttachedBug = {
      id: makeId(),
      table,
      severity,
      text: clean,
      fixed: false,
    };
    onChange([...bugs, next]);
  };

  const handleRollAndAttach = () => {
    if (!entries.length) return;
    const idx = Math.floor(Math.random() * entries.length);
    const entry = entries[idx];
    const sev = inferSeverityFromRoll(idx);
    attachBug(selectedTable, entry, sev);
    setLastRolled(`Rolled ${idx + 1}/10 → Attached: ${entry}`);
  };

  const handlePickAttach = () => {
    const entry = entries[selectedEntryIdx];
    if (!entry) return;
    attachBug(selectedTable, entry, inferSeverityFromRoll(selectedEntryIdx));
    setLastRolled(null);
  };

  const handleCustomAttach = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customText.trim()) return;
    attachBug('Custom Flaw', customText, customSeverity);
    setCustomText('');
    setLastRolled(null);
  };

  const toggleFixed = (id: string) => {
    onChange(bugs.map((b) => (b.id === id ? { ...b, fixed: !b.fixed } : b)));
  };

  const removeBug = (id: string) => {
    onChange(bugs.filter((b) => b.id !== id));
  };

  return (
    <div className="mt-4 border border-[var(--border-line)] bg-[var(--bg-surface)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 text-xs font-bold text-[var(--ink-main)]">
          {open ? <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)]" /> : <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />}
          <Bug className="w-3.5 h-3.5 text-[var(--warn)]" />
          Design Bugs &amp; Flaws (VDS pp. 109–114)
        </span>
        <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
          {bugs.length === 0
            ? 'None attached'
            : `${activeCount} active${fixedCount > 0 ? ` · ${fixedCount} fixed` : ''}`}
        </span>
      </button>

      {open && (
        <div className="px-3 pb-3 pt-2 border-t border-[var(--border-line)] space-y-3">
          <p className="text-xs text-[var(--ink-muted)] leading-snug">
            Attach official VDS bugs or custom flaws directly to <span className="font-medium text-[var(--ink-main)]">{itemLabel}</span>. Attached bugs appear in your live stat sheet, Discord export, and are saved with the build.
          </p>

          {/* Official VDS Table Picker + Roll or Direct Attach */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  VDS Bug Table
                </label>
                <select
                  value={selectedTable}
                  onChange={(e) => {
                    setSelectedTable(e.target.value);
                    setSelectedEntryIdx(0);
                  }}
                  className="h-9 px-2 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  {tableNames.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  Specific Bug (1–10)
                </label>
                <select
                  value={selectedEntryIdx}
                  onChange={(e) => setSelectedEntryIdx(Number(e.target.value))}
                  className="h-9 px-2 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  {entries.map((entry, idx) => (
                    <option key={idx} value={idx}>
                      {entry.length > 74 ? `${entry.slice(0, 72)}…` : entry}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handlePickAttach}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Attach Selected Bug
              </button>
              <button
                type="button"
                onClick={handleRollAndAttach}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[var(--warn)] bg-[var(--bg-well)] text-[var(--warn)] hover:bg-[var(--bg-hover)] flex items-center gap-1.5 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5" />
                Roll 1d10 &amp; Attach
              </button>
              {onSendToCrafting && (
                <button
                  type="button"
                  onClick={onSendToCrafting}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  Open in Crafting &amp; Bugs
                </button>
              )}
            </div>

            {lastRolled && (
              <div role="status" aria-live="polite" className="p-2 text-xs bg-[var(--bg-well)] border border-[var(--warn)] text-[var(--ink-main)]">
                {lastRolled}
              </div>
            )}
          </div>

          {/* Custom Bug Form */}
          <form onSubmit={handleCustomAttach} className="pt-2 border-t border-[var(--border-line)] space-y-2">
            <label className="block text-[11px] font-semibold text-[var(--ink-muted)]">
              Or Add Custom Bug / Quirk
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="e.g., AI refuses orders during solar storms, or Barrel fouls after 60 rds"
                className="flex-1 h-9 px-2.5 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
              />
              <select
                value={customSeverity}
                onChange={(e) => setCustomSeverity(e.target.value as BugSeverity)}
                className="h-9 px-2 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] sm:w-28"
              >
                {SEVERITY_OPTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!customText.trim()}
                className="min-h-[36px] px-3 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)] disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>

          {/* Attached Bugs List */}
          {bugs.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-line)] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--ink-muted)]">
                  Attached to Build ({bugs.length})
                </span>
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-[11px] font-medium text-[var(--danger)] hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              </div>
              <div className="space-y-1.5">
                {bugs.map((bug) => {
                  const sevMeta = SEVERITY_OPTS.find((s) => s.id === bug.severity) || SEVERITY_OPTS[1];
                  return (
                    <div
                      key={bug.id}
                      className={`p-2 border text-xs flex items-start gap-2 ${
                        bug.fixed
                          ? 'bg-[var(--bg-well)] border-[var(--border-line)] opacity-70'
                          : 'bg-[var(--bg-canvas)] border-[var(--border-line)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFixed(bug.id)}
                        aria-label={bug.fixed ? 'Mark bug active' : 'Mark bug fixed'}
                        title={bug.fixed ? 'Mark Active (Unfixed)' : 'Mark Debugged / Fixed'}
                        className="mt-0.5 text-[var(--ink-muted)] hover:text-[var(--ok)] shrink-0 cursor-pointer"
                      >
                        {bug.fixed ? (
                          <CheckCircle2 className="w-4 h-4 text-[var(--ok)]" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                          <span className={`px-1.5 py-0.5 text-[11px] font-semibold border ${sevMeta.cls}`}>
                            {sevMeta.label}
                          </span>
                          <span className="text-[11px] font-mono-num text-[var(--ink-muted)] truncate">
                            {bug.table}
                          </span>
                          {bug.fixed && (
                            <span className="text-[11px] font-bold text-[var(--ok)]">
                              [Fixed]
                            </span>
                          )}
                        </div>
                        <p className={`text-xs leading-snug ${bug.fixed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-main)]'}`}>
                          {bug.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeBug(bug.id)}
                        aria-label="Remove bug"
                        title="Remove bug"
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
};
