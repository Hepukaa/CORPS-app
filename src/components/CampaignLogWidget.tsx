import React, { useState } from 'react';
import {
  Backpack,
  ChevronDown,
  ChevronUp,
  Coins,
  Dices,
  Hand,
  HeartPulse,
  Package,
  Radio,
  ScrollText,
} from 'lucide-react';
import { PartyActivityLog, PartyActivityLogKind } from '../lib/storage';

interface CampaignLogWidgetProps {
  campaignActive: boolean;
  partyName?: string;
  logs: PartyActivityLog[];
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
  partyName,
  logs,
}) => {
  const [expanded, setExpanded] = useState(true);

  if (!campaignActive) return null;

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
            return (
              <div
                key={entry.id}
                className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 space-y-0.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex items-center gap-1 px-1 py-0 text-[9.5px] font-mono-num font-bold uppercase border ${meta.badge}`}
                  >
                    {meta.icon}
                    <span>{entry.kind}</span>
                  </span>
                  <span className="text-[9.5px] font-mono-num text-[var(--ink-muted)]">
                    {formatTimeShort(entry.createdAtMs)}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[var(--ink-main)] leading-snug break-words">
                  {entry.summary}
                </div>
                {entry.detail && (
                  <div className="text-[10px] font-mono-num text-[var(--ink-muted)] leading-snug break-words">
                    {entry.detail}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
