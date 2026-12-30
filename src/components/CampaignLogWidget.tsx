import React, { useState } from 'react';
import {
  Backpack,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Dices,
  Hand,
  HeartPulse,
  Package,
  Pencil,
  Radio,
  ScrollText,
  Trash2,
  X,
} from 'lucide-react';
import {
  PartyActivityLog,
  PartyActivityLogKind,
  deletePartyActivityLog,
  updatePartyActivityLog,
} from '../lib/storage';

interface CampaignLogWidgetProps {
  campaignActive: boolean;
  partyCode?: string | null;
  partyName?: string;
  currentUserUid?: string | null;
  partyOwnerId?: string | null;
  logs: PartyActivityLog[];
  onNotify?: (msg: string) => void;
}

const KIND_STYLE: Record<
  PartyActivityLogKind,
  { badge: string; icon: React.ReactNode }
> = {
  dice: {
    badge: 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]',
    icon: <Dices className="w-3 h-3 shrink-0" />,
  },
  equip: {
    badge: 'border-sky-600/50 bg-sky-600/10 text-sky-700 dark:text-sky-300',
    icon: <Hand className="w-3 h-3 shrink-0" />,
  },
  stash: {
    badge: 'border-violet-600/50 bg-violet-600/10 text-violet-700 dark:text-violet-300',
    icon: <Package className="w-3 h-3 shrink-0" />,
  },
  purchase: {
    badge: 'border-amber-600/50 bg-amber-600/10 text-amber-700 dark:text-amber-300',
    icon: <Coins className="w-3 h-3 shrink-0" />,
  },
  carry: {
    badge: 'border-teal-600/50 bg-teal-600/10 text-teal-700 dark:text-teal-300',
    icon: <Backpack className="w-3 h-3 shrink-0" />,
  },
  medical: {
    badge: 'border-rose-600/50 bg-rose-600/10 text-rose-700 dark:text-rose-300',
    icon: <HeartPulse className="w-3 h-3 shrink-0" />,
  },
  system: {
    badge: 'border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300',
    icon: <Radio className="w-3 h-3 shrink-0" />,
  },
};

function formatTimeShort(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const CampaignLogWidget: React.FC<CampaignLogWidgetProps> = ({
  campaignActive,
  partyCode,
  partyName,
  currentUserUid,
  partyOwnerId,
  logs,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSummary, setEditSummary] = useState('');
  const [editDetail, setEditDetail] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!campaignActive) return null;

  const startEdit = (entry: PartyActivityLog) => {
    setEditingId(entry.id);
    setEditSummary(entry.summary);
    setEditDetail(entry.detail || '');
  };

  const saveEdit = async (entryId: string) => {
    if (!partyCode || !editSummary.trim()) return;
    setBusyId(entryId);
    try {
      await updatePartyActivityLog(partyCode, entryId, {
        summary: editSummary.trim(),
        detail: editDetail.trim(),
      });
      setEditingId(null);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update log entry.');
    } finally {
      setBusyId(null);
    }
  };

  const deleteEntry = async (entryId: string) => {
    if (!partyCode) return;
    setBusyId(entryId);
    try {
      await deletePartyActivityLog(partyCode, entryId);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not delete log entry.');
    } finally {
      setBusyId(null);
    }
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="fixed bottom-3 left-3 z-30 inline-flex items-center gap-1.5 px-2.5 py-1.5 border-2 border-emerald-600 bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-lg text-xs font-bold cursor-pointer hover:bg-[var(--bg-well)]"
        title="Expand Campaign Activity & Dice Log"
      >
        <Radio className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
        <span>Campaign Log ({logs.length})</span>
        <ChevronUp className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
      </button>
    );
  }

  return (
    <div
      data-prevent-scroll-chain="true"
      className="fixed bottom-3 left-3 z-30 w-72 h-72 max-w-[calc(100vw-24px)] border-2 border-emerald-600/80 bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl flex flex-col"
      aria-label="Campaign Activity and Dice Log"
    >
      {/* Header */}
      <div className="px-2.5 py-1.5 border-b border-[var(--border-strong)] bg-[var(--bg-well)] flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <ScrollText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="text-[11px] font-bold truncate">
            Campaign Log{partyName ? ` · ${partyName}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[9.5px] font-mono-num px-1 border border-emerald-600/50 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-bold">
            LIVE
          </span>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Minimize campaign log"
            title="Minimize"
            className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Scrollable Feed */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 text-[11px]">
        {logs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-[var(--ink-muted)] px-3">
            <Radio className="w-5 h-5 mb-1.5 text-emerald-600 opacity-70" />
            <p className="font-medium">Campaign Session Started</p>
            <p className="text-[10px] mt-0.5">
              Dice rolls, drawn/stowed gear, stash swaps, and party actions appear here live.
            </p>
          </div>
        ) : (
          logs.map((entry) => {
            const meta = KIND_STYLE[entry.kind] || KIND_STYLE.system;
            const canModify =
              Boolean(partyCode && currentUserUid) &&
              (entry.actorUid === currentUserUid || partyOwnerId === currentUserUid);
            const isEditing = editingId === entry.id;
            const isBusy = busyId === entry.id;
            return (
              <div
                key={entry.id}
                className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex items-center gap-1 px-1 py-0 text-[9.5px] font-mono-num font-bold uppercase border ${meta.badge}`}
                  >
                    {meta.icon}
                    <span>{entry.kind}</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <span className="text-[9.5px] font-mono-num text-[var(--ink-muted)]">
                      {formatTimeShort(entry.createdAtMs)}
                    </span>
                    {canModify && !isEditing && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEdit(entry)}
                          title="Edit log entry"
                          className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer disabled:opacity-40"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void deleteEntry(entry.id)}
                          title="Delete log entry"
                          className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {isEditing ? (
                  <div className="space-y-1">
                    <input
                      type="text"
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      maxLength={240}
                      className="w-full px-1.5 py-0.5 text-[10.5px] bg-[var(--bg-surface)] border border-[var(--border-line)]"
                    />
                    <input
                      type="text"
                      value={editDetail}
                      onChange={(e) => setEditDetail(e.target.value)}
                      maxLength={400}
                      placeholder="Optional detail..."
                      className="w-full px-1.5 py-0.5 text-[10px] font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)]"
                    />
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void saveEdit(entry.id)}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                      >
                        <Check className="w-2.5 h-2.5" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-[11px] font-medium text-[var(--ink-main)] leading-snug break-words">
                      {entry.summary}
                    </div>
                    {entry.detail && (
                      <div className="text-[10px] font-mono-num text-[var(--ink-muted)] leading-snug break-words">
                        {entry.detail}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
