import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Terminal, Trash2 } from 'lucide-react';
import type { CorpsCharacter } from '../engine/characterMath';
import type { SavedBuild } from '../lib/storage';
import {
  type CorpsCommandResult,
  type CorpsCommandTargetCandidate,
  executeCorpsCommand,
} from '../engine/corpsCommandEngine';

interface CorpsCommandLogEntry {
  id: string;
  input: string;
  result: CorpsCommandResult;
  timestamp: string;
}

interface CorpsCommandBarProps {
  activeCharacter: CorpsCharacter;
  activeTabId: string;
  activeIsLocked?: boolean;
  openTargets: CorpsCommandTargetCandidate[];
  allBuilds: SavedBuild[];
  onApplyCharacterUpdate: (tabId: string, updater: (prev: CorpsCharacter) => CorpsCharacter) => void;
  onNotify?: (msg: string) => void;
}

const QUICK_EXAMPLES = [
  { label: 'dam 8 L 3 ap', cmd: 'dam 8 L 3 ap' },
  { label: 'dam 6 NL head hp', cmd: 'dam 6 NL head hp' },
  { label: 'inv find', cmd: 'inv find' },
  { label: 'forge find Beretta', cmd: 'forge find Beretta' },
  { label: 'help', cmd: 'help' },
];

export const CorpsCommandBar: React.FC<CorpsCommandBarProps> = ({
  activeCharacter,
  activeTabId,
  activeIsLocked,
  openTargets,
  allBuilds,
  onApplyCharacterUpdate,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [logs, setLogs] = useState<CorpsCommandLogEntry[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const runCommand = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const result = executeCorpsCommand(trimmed, {
      activeCharacter,
      activeTabId,
      activeIsLocked,
      openTargets,
      allBuilds,
    });

    if (result.ok && result.updater && result.mutatedTargetTabId) {
      onApplyCharacterUpdate(result.mutatedTargetTabId, result.updater);
      onNotify?.(result.summary);
    }

    const now = new Date();
    const ts = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs((prev) => [
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        input: trimmed,
        result,
        timestamp: ts,
      },
      ...prev.slice(0, 29),
    ]);
    setHistory((prev) => [trimmed, ...prev.filter((h) => h !== trimmed)].slice(0, 40));
    setHistoryIdx(-1);
    setInput('');
    setExpanded(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runCommand(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      if (history.length === 0) return;
      e.preventDefault();
      const nextIdx = Math.min(history.length - 1, historyIdx + 1);
      setHistoryIdx(nextIdx);
      setInput(history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      if (historyIdx < 0) return;
      e.preventDefault();
      const nextIdx = historyIdx - 1;
      setHistoryIdx(nextIdx);
      setInput(nextIdx >= 0 ? history[nextIdx] : '');
    }
  };

  return (
    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
      <div className="px-3 py-1.5 bg-[var(--bg-well)] flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-main)] hover:text-[var(--accent)] cursor-pointer shrink-0"
          title="Toggle CORPS Command Console output & quick syntax"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <Terminal className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>CORPS Commands</span>
        </button>

        <form onSubmit={handleSubmit} className="flex-1 min-w-[220px] flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="damage 8 L 3 ap  |  inv equip 2 knife  |  forge find Beretta  |  help"
            className="flex-1 min-w-0 px-2.5 py-1 text-xs font-mono border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            className="px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer shrink-0"
          >
            Run
          </button>
        </form>

        {logs.length > 0 && (
          <button
            type="button"
            onClick={() => setLogs([])}
            title="Clear command log"
            className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3 h-3" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        )}
      </div>

      {expanded && (
        <div className="border-t border-[var(--border-line)] px-3 py-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="font-bold uppercase tracking-wider text-[var(--ink-muted)]">Try:</span>
            {QUICK_EXAMPLES.map((ex) => (
              <button
                key={ex.cmd}
                type="button"
                onClick={() => {
                  if (ex.cmd === 'help' || ex.cmd.startsWith('inv find') || ex.cmd.startsWith('forge find')) {
                    runCommand(ex.cmd);
                  } else {
                    setInput(ex.cmd);
                    inputRef.current?.focus();
                  }
                }}
                className="px-1.5 py-0.5 font-mono border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                {ex.label}
              </button>
            ))}
            <span className="text-[var(--ink-muted)] ml-auto hidden md:inline">
              Target another open CORPS tab with <code className="font-mono">@Name</code>
            </span>
          </div>

          {logs.length === 0 ? (
            <div className="text-[11px] text-[var(--ink-muted)] font-mono bg-[var(--bg-canvas)] border border-[var(--border-line)] px-2.5 py-2 space-y-0.5">
              <div>• <strong>damage</strong> / <strong>dam</strong> &lt;DV&gt; &lt;L|NL|Comb&gt; &lt;1–10|0|LocName&gt; [AP|HP] [@Target]</div>
              <div>• <strong>inventory</strong> / <strong>inv</strong> &lt;find|equip|carry|stow&gt; [X] &lt;item&gt;</div>
              <div>• <strong>forge</strong> &lt;find|equip|carry|stow&gt; [X] &lt;item&gt;</div>
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className={`border px-2.5 py-1.5 text-xs ${
                    entry.result.ok
                      ? 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                      : 'border-[var(--danger)] bg-[var(--danger-soft)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--ink-muted)]">
                    <span className="truncate">&gt; {entry.input}</span>
                    <span className="shrink-0">{entry.timestamp}</span>
                  </div>
                  <div
                    className={`font-semibold mt-0.5 ${
                      entry.result.ok ? 'text-[var(--ink-main)]' : 'text-[var(--danger)]'
                    }`}
                  >
                    {entry.result.summary}
                  </div>
                  {entry.result.details.length > 0 && (
                    <div className="mt-1 space-y-0.5 text-[11px] font-mono text-[var(--ink-muted)] whitespace-pre-wrap">
                      {entry.result.details.map((line, idx) => (
                        <div key={idx}>{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
