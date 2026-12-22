import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { Clock, Moon, Send } from 'lucide-react';
import {
  SharedCharacterSnapshot,
  createPartyActionRequest,
  sendPartyChatMessage,
} from '../lib/storage';

interface PartyDowntimePanelProps {
  user: User | null;
  activePartyCode: string | null;
  activePartyName?: string;
  partyMembers: SharedCharacterSnapshot[];
  onApplyDowntimeToOwnCharacters: (addHours: number, label: string, note: string) => Promise<number>;
  onLogActivity?: (summary: string, detail?: string) => void;
  onNotify: (msg: string) => void;
}

const PRESETS: { label: string; hours: number }[] = [
  { label: '+15m', hours: 0.25 },
  { label: '+1h', hours: 1 },
  { label: '+8h Sleep', hours: 8 },
  { label: '+1 Day', hours: 24 },
  { label: '+5 Days', hours: 120 },
  { label: '+7.5 Days', hours: 180 },
  { label: '+30 Days', hours: 720 },
];

export const PartyDowntimePanel: React.FC<PartyDowntimePanelProps> = ({
  user,
  activePartyCode,
  partyMembers,
  onApplyDowntimeToOwnCharacters,
  onLogActivity,
  onNotify,
}) => {
  const [customVal, setCustomVal] = useState('5');
  const [customUnit, setCustomUnit] = useState<'min' | 'hr' | 'day'>('day');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (!activePartyCode || !user) return null;

  const formatLabel = (hrs: number) => {
    if (hrs < 1) return `${Math.round(hrs * 60)}m`;
    if (hrs < 24) return `${Number(hrs.toFixed(2))}h`;
    return `${Number((hrs / 24).toFixed(2))}d`;
  };

  const handleDispatchDowntime = async (addHours: number, explicitLabel?: string) => {
    if (!Number.isFinite(addHours) || addHours <= 0 || busy) return;
    setBusy(true);
    const label = explicitLabel || `+${formatLabel(addHours)}`;
    const cleanNote = note.trim();
    try {
      const ownUpdated = await onApplyDowntimeToOwnCharacters(addHours, label, cleanNote);
      const teammates = partyMembers.filter((m) => m.ownerId !== user.uid);
      let sentReqs = 0;
      for (const m of teammates) {
        try {
          await createPartyActionRequest(activePartyCode, {
            actionType: 'downtime_rest',
            requesterUid: user.uid,
            requesterName: user.displayName || user.email?.split('@')[0] || 'GM',
            requesterCharId: '',
            requesterCharName: user.displayName || 'GM',
            targetUid: m.ownerId,
            targetCharId: m.id,
            targetCharName: m.name || 'Operative',
            skillName: 'Party Downtime',
            skillLevel: 0,
            customMessage: cleanNote
              ? `Party Downtime (${label}): ${cleanNote}`
              : `GM advanced party downtime by ${label} — approve to apply fractional recovery with your care modifier.`,
            payloadJson: JSON.stringify({ addHours, label, note: cleanNote }),
            status: 'pending',
          });
          sentReqs++;
        } catch {
          // Skip teammate if blocked or policy error
        }
      }

      const summary = `⏳ **Party Downtime (${label})**${cleanNote ? ` — ${cleanNote}` : ''} (${ownUpdated} own sheet${ownUpdated === 1 ? '' : 's'} healed${sentReqs > 0 ? `, ${sentReqs} teammate request${sentReqs === 1 ? '' : 's'} sent` : ''})`;
      await sendPartyChatMessage(activePartyCode, {
        senderUid: user.uid,
        senderName: user.displayName || user.email?.split('@')[0] || 'GM',
        text: summary,
        kind: 'system',
      }).catch(() => {});
      onLogActivity?.(`Party Downtime ${label}`, cleanNote || `${ownUpdated} updated · ${sentReqs} notified`);
      onNotify(
        `Advanced party downtime by ${label}: ${ownUpdated} own sheet${ownUpdated === 1 ? '' : 's'} updated, ${sentReqs} teammate${sentReqs === 1 ? '' : 's'} notified in Requests.`
      );
      setNote('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to advance party downtime.');
    } finally {
      setBusy(false);
    }
  };

  const numVal = Number(customVal);
  const validCustom = Number.isFinite(numVal) && numVal > 0;
  const customHours = validCustom
    ? customUnit === 'min'
      ? numVal / 60
      : customUnit === 'day'
        ? numVal * 24
        : numVal
    : 0;

  return (
    <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-line)]">
        <div className="flex items-center gap-1.5">
          <Moon className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="font-bold text-sm text-[var(--ink-main)]">
            Party-Wide Rest &amp; Downtime Clock
          </h3>
        </div>
        <span className="text-[10.5px] text-[var(--ink-muted)] font-mono-num">
          {partyMembers.length} linked operative{partyMembers.length === 1 ? '' : 's'}
        </span>
      </div>
      <p className="text-[11px] text-[var(--ink-muted)]">
        Advance campaign time for the whole party at once. Your own sheets heal immediately with fractional CORPS/SpaceTime rates; teammates receive a 1-click Rest request applying their own care modifier &amp; HLT cap.
      </p>

      <div className="flex flex-wrap items-center gap-1">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={busy}
            onClick={() => void handleDispatchDowntime(p.hours, p.label)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono-num font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer disabled:opacity-40"
          >
            <Clock className="w-3 h-3 text-[var(--accent)]" />
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <input
          type="number"
          min={0.1}
          step="any"
          value={customVal}
          onChange={(e) => setCustomVal(e.target.value)}
          className="w-16 px-1.5 py-1 text-xs font-mono-num text-center border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
        />
        <select
          value={customUnit}
          onChange={(e) => setCustomUnit(e.target.value as 'min' | 'hr' | 'day')}
          className="px-1.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
        >
          <option value="min">min</option>
          <option value="hr">hr</option>
          <option value="day">day</option>
        </select>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note (e.g. Safe house recovery, orbital transit)…"
          maxLength={200}
          className="flex-1 min-w-[160px] px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
        />
        <button
          type="button"
          disabled={busy || !validCustom}
          onClick={() => void handleDispatchDowntime(customHours)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3 h-3" />
          {busy ? 'Sending…' : 'Advance Party'}
        </button>
      </div>
    </div>
  );
};
