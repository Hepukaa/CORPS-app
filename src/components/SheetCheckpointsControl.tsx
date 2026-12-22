import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, Check, History, Plus, Redo2, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { ViewportPopover } from './ViewportPopover';

export interface SheetCheckpoint<T> {
  id: string;
  label: string;
  savedAtMs: number;
  summary: string;
  data: T;
}

const MAX_UNDO_STEPS = 25;
const MAX_CHECKPOINTS = 12;

function loadCheckpoints<T>(storageKey: string): SheetCheckpoint<T>[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is SheetCheckpoint<T> =>
        Boolean(x && typeof x === 'object' && typeof x.id === 'string' && typeof x.label === 'string' && x.data)
    );
  } catch {
    return [];
  }
}

function saveCheckpoints<T>(storageKey: string, list: SheetCheckpoint<T>[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(list.slice(0, MAX_CHECKPOINTS)));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSheetUndoAndCheckpoints<T>({
  sheetKey,
  currentData,
  onRestoreData,
  summarize,
  onNotify,
  disabled = false,
}: {
  sheetKey: string;
  currentData: T;
  onRestoreData: (next: T) => void;
  summarize: (data: T) => string;
  onNotify?: (msg: string) => void;
  disabled?: boolean;
}) {
  const storageKey = `sheet_checkpoints_v1:${sheetKey}`;
  const [undoStack, setUndoStack] = useState<T[]>([]);
  const [redoStack, setRedoStack] = useState<T[]>([]);
  const [checkpoints, setCheckpoints] = useState<SheetCheckpoint<T>[]>(() => loadCheckpoints<T>(storageKey));

  const lastSnapshotJsonRef = useRef<string>('');
  const lastSnapshotDataRef = useRef<T>(currentData);
  const lastPushMsRef = useRef<number>(0);
  const suppressNextRecordRef = useRef<boolean>(false);
  const prevSheetKeyRef = useRef<string>(sheetKey);

  // Reset undo/redo and reload checkpoints when switching characters/tabs
  useEffect(() => {
    if (prevSheetKeyRef.current !== sheetKey) {
      prevSheetKeyRef.current = sheetKey;
      setUndoStack([]);
      setRedoStack([]);
      setCheckpoints(loadCheckpoints<T>(storageKey));
      try {
        lastSnapshotJsonRef.current = JSON.stringify(currentData);
      } catch {
        lastSnapshotJsonRef.current = '';
      }
      lastSnapshotDataRef.current = currentData;
      lastPushMsRef.current = Date.now();
    }
  }, [sheetKey, storageKey, currentData]);

  // Throttled automatic undo history capture
  useEffect(() => {
    if (disabled) return;
    let curJson = '';
    try {
      curJson = JSON.stringify(currentData);
    } catch {
      return;
    }
    if (!lastSnapshotJsonRef.current) {
      lastSnapshotJsonRef.current = curJson;
      lastSnapshotDataRef.current = currentData;
      lastPushMsRef.current = Date.now();
      return;
    }
    if (curJson === lastSnapshotJsonRef.current) return;

    if (suppressNextRecordRef.current) {
      suppressNextRecordRef.current = false;
      lastSnapshotJsonRef.current = curJson;
      lastSnapshotDataRef.current = currentData;
      return;
    }

    const now = Date.now();
    const prevSnap = lastSnapshotDataRef.current;
    // Push the previous state onto undo stack if at least 1.2s passed since last undo snapshot
    if (now - lastPushMsRef.current >= 1200) {
      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), prevSnap]);
      setRedoStack([]);
      lastPushMsRef.current = now;
    }
    lastSnapshotJsonRef.current = curJson;
    lastSnapshotDataRef.current = currentData;
  }, [currentData, disabled]);

  const handleUndo = useCallback(() => {
    if (disabled || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    suppressNextRecordRef.current = true;
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s.slice(-(MAX_UNDO_STEPS - 1)), currentData]);
    onRestoreData(prev);
    onNotify?.('Undid last sheet change.');
  }, [disabled, undoStack, currentData, onRestoreData, onNotify]);

  const handleRedo = useCallback(() => {
    if (disabled || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    suppressNextRecordRef.current = true;
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s.slice(-(MAX_UNDO_STEPS - 1)), currentData]);
    onRestoreData(next);
    onNotify?.('Redid sheet change.');
  }, [disabled, redoStack, currentData, onRestoreData, onNotify]);

  const createCheckpoint = useCallback(
    (labelRaw: string) => {
      const label = labelRaw.trim() || `Checkpoint ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      let cloned: T = currentData;
      try {
        cloned = JSON.parse(JSON.stringify(currentData));
      } catch {
        cloned = currentData;
      }
      const cp: SheetCheckpoint<T> = {
        id: `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: label.slice(0, 60),
        savedAtMs: Date.now(),
        summary: summarize(currentData),
        data: cloned,
      };
      setCheckpoints((prev) => {
        const next = [cp, ...prev].slice(0, MAX_CHECKPOINTS);
        saveCheckpoints(storageKey, next);
        return next;
      });
      onNotify?.(`Saved session checkpoint "${cp.label}".`);
    },
    [currentData, storageKey, summarize, onNotify]
  );

  const restoreCheckpoint = useCallback(
    (cp: SheetCheckpoint<T>) => {
      if (disabled) return;
      let cloned: T = cp.data;
      try {
        cloned = JSON.parse(JSON.stringify(cp.data));
      } catch {
        cloned = cp.data;
      }
      // Push current state onto undo stack so restoring a checkpoint is itself undoable
      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), currentData]);
      setRedoStack([]);
      suppressNextRecordRef.current = true;
      onRestoreData(cloned);
      onNotify?.(`Restored checkpoint "${cp.label}" (use Undo to revert).`);
    },
    [disabled, currentData, onRestoreData, onNotify]
  );

  const deleteCheckpoint = useCallback(
    (id: string) => {
      setCheckpoints((prev) => {
        const next = prev.filter((c) => c.id !== id);
        saveCheckpoints(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  return {
    canUndo: !disabled && undoStack.length > 0,
    canRedo: !disabled && redoStack.length > 0,
    undoCount: undoStack.length,
    redoCount: redoStack.length,
    checkpoints,
    handleUndo,
    handleRedo,
    createCheckpoint,
    restoreCheckpoint,
    deleteCheckpoint,
  };
}

interface SheetCheckpointsControlProps<T> {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  checkpoints: SheetCheckpoint<T>[];
  onUndo: () => void;
  onRedo: () => void;
  onCreateCheckpoint: (label: string) => void;
  onRestoreCheckpoint: (cp: SheetCheckpoint<T>) => void;
  onDeleteCheckpoint: (id: string) => void;
  disabled?: boolean;
}

export function SheetCheckpointsControl<T>({
  canUndo,
  canRedo,
  undoCount,
  redoCount,
  checkpoints,
  onUndo,
  onRedo,
  onCreateCheckpoint,
  onRestoreCheckpoint,
  onDeleteCheckpoint,
  disabled = false,
}: SheetCheckpointsControlProps<T>) {
  const [open, setOpen] = useState(false);
  const [labelDraft, setLabelDraft] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);

  if (disabled) return null;

  const submitCheckpoint = () => {
    onCreateCheckpoint(labelDraft);
    setLabelDraft('');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1200);
  };

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={!canUndo}
        onClick={onUndo}
        title={canUndo ? `Undo last sheet change (${undoCount} in stack)` : 'Nothing to undo yet'}
        className="inline-flex items-center gap-1 px-2 py-1 min-h-[32px] text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
      >
        <Undo2 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Undo</span>
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={onRedo}
        title={canRedo ? `Redo (${redoCount})` : 'Nothing to redo'}
        className="inline-flex items-center gap-1 px-1.5 py-1 min-h-[32px] text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
      >
        <Redo2 className="w-3.5 h-3.5" />
      </button>
      <button
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Named Session Checkpoints — save snapshots before combat or downtime and roll back anytime"
        className={`inline-flex items-center gap-1 px-2 py-1 min-h-[32px] text-xs font-semibold border cursor-pointer ${
          open
            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
        }`}
      >
        <History className="w-3.5 h-3.5" />
        <span>Checkpoints{checkpoints.length > 0 ? ` (${checkpoints.length})` : ''}</span>
      </button>

      <ViewportPopover
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        preferredWidth={320}
        align="right"
        className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl p-2.5 space-y-2 text-xs"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1.5">
          <span className="font-bold flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-[var(--accent)]" />
            Session Checkpoints
          </span>
          <span className="text-[10px] text-[var(--ink-muted)] font-mono-num">
            {checkpoints.length}/{MAX_CHECKPOINTS}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <input
            type="text"
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitCheckpoint();
              }
            }}
            placeholder="e.g. Pre-Combat, Start of Session 5…"
            maxLength={60}
            className="flex-1 min-w-0 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
          />
          <button
            type="button"
            onClick={submitCheckpoint}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 shrink-0"
          >
            {justSaved ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
            <span>{justSaved ? 'Saved' : 'Save'}</span>
          </button>
        </div>

        {checkpoints.length === 0 ? (
          <div className="text-[11px] text-[var(--ink-muted)] bg-[var(--bg-canvas)] border border-dashed border-[var(--border-line)] p-3 text-center">
            No checkpoints yet. Save one before a firefight or downtime jump to roll back in one click.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
            {checkpoints.map((cp) => (
              <div
                key={cp.id}
                className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="font-bold text-[11.5px] truncate">{cp.label}</div>
                    <div className="text-[10px] text-[var(--ink-muted)] font-mono-num">
                      {new Date(cp.savedAtMs).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreCheckpoint(cp);
                        setOpen(false);
                      }}
                      title="Restore this checkpoint (current sheet pushed to Undo)"
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCheckpoint(cp.id)}
                      title="Delete checkpoint"
                      className="p-1 text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                {cp.summary && (
                  <div className="text-[10px] font-mono-num text-[var(--ink-muted)] truncate">
                    {cp.summary}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </ViewportPopover>
    </div>
  );
}
