import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { splitDiscordMessages } from '../utils/formatters';
import { backdropDismissProps } from '../utils/modalBackdrop';

export interface ForgeCopyOption {
  id: string;
  label: string;
  desc: string;
  getText: () => string;
}

interface ForgeCopyModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  options: ForgeCopyOption[];
  selectedOptionId?: string;
  onSelectOptionId?: (id: string) => void;
  onNotify?: (msg: string) => void;
}

export const ForgeCopyModal: React.FC<ForgeCopyModalProps> = ({
  open,
  onClose,
  title,
  subtitle = 'Pick a stat format below, preview the output, and copy to clipboard (auto-split ≤1,950 chars for Discord).',
  options,
  selectedOptionId,
  onSelectOptionId,
  onNotify,
}) => {
  const [internalId, setInternalId] = useState<string>(() => selectedOptionId || options[0]?.id || '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeId = useMemo(() => {
    const candidate = selectedOptionId ?? internalId;
    if (options.some((o) => o.id === candidate)) return candidate;
    return options[0]?.id || '';
  }, [selectedOptionId, internalId, options]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) setCopiedKey(null);
  }, [open, activeId]);

  const activeOption = useMemo(
    () => options.find((o) => o.id === activeId) || options[0] || null,
    [options, activeId]
  );

  const formattedText = useMemo(() => {
    if (!open || !activeOption) return '';
    try {
      return activeOption.getText() || '';
    } catch {
      return '';
    }
  }, [open, activeOption]);

  const parts = useMemo(() => {
    if (!formattedText) return [''];
    return splitDiscordMessages(formattedText);
  }, [formattedText]);

  if (!open || !activeOption) return null;

  const selectMode = (id: string) => {
    setInternalId(id);
    onSelectOptionId?.(id);
  };

  const copyPayload = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(`Copied ${label} to clipboard.`);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      onNotify?.('Clipboard permission denied — select and copy from the preview box.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Copy or Export ${title}`}
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 py-2.5 bg-[var(--bg-well)] border-b border-[var(--border-strong)] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold truncate">Copy / Export — {title}</h2>
            <p className="text-[11px] text-[var(--ink-muted)]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close copy export modal"
            className="px-2.5 py-1 text-xs font-bold border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent)] inline-flex items-center gap-1 shrink-0"
          >
            <X className="w-3.5 h-3.5" /> Close
          </button>
        </div>

        <div className="p-3 border-b border-[var(--border-line)] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selectMode(opt.id)}
                  className={`px-2.5 py-1.5 text-xs border cursor-pointer transition-colors ${
                    opt.id === activeOption.id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                      : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)] hover:border-[var(--accent)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono-num font-semibold text-[var(--accent)] whitespace-nowrap">
              {formattedText.length.toLocaleString()} chars · {parts.length}{' '}
              {parts.length === 1 ? 'message' : 'parts'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--ink-muted)]">{activeOption.desc}</div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 bg-[var(--bg-canvas)] space-y-3 min-h-[200px]">
          {parts.map((part, idx) => (
            <div key={idx} className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
              {parts.length > 1 && (
                <div className="px-2.5 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between text-[11px] font-mono-num">
                  <span className="font-bold">
                    Part {idx + 1} of {parts.length} ({part.length.toLocaleString()} chars)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyPayload(part, `part_${idx}`, `${activeOption.label} (Part ${idx + 1}/${parts.length})`)
                    }
                    className="px-2 py-0.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
                  >
                    {copiedKey === `part_${idx}` ? 'Copied!' : `Copy Part ${idx + 1}`}
                  </button>
                </div>
              )}
              <pre className="p-2.5 text-[11px] font-mono-num whitespace-pre-wrap break-words overflow-x-auto leading-relaxed select-all">
                {part}
              </pre>
            </div>
          ))}
        </div>

        <div className="px-3.5 py-2.5 bg-[var(--bg-well)] border-t border-[var(--border-strong)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {parts.length > 1 &&
              parts.map((part, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    void copyPayload(part, `btn_${idx}`, `${activeOption.label} (Part ${idx + 1}/${parts.length})`)
                  }
                  className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 inline-flex items-center gap-1.5"
                >
                  {copiedKey === `btn_${idx}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === `btn_${idx}` ? `Copied Part ${idx + 1}` : `Copy Part ${idx + 1}`}
                </button>
              ))}
            <button
              type="button"
              onClick={() => void copyPayload(formattedText, 'all', activeOption.label)}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 ${
                parts.length === 1
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                  : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              {copiedKey === 'all' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'all'
                ? 'Copied!'
                : parts.length === 1
                  ? `Copy ${activeOption.label}`
                  : 'Copy All (Combined)'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
