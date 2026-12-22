import React, { useRef, useState } from 'react';
import {
  Bold,
  Code,
  Eye,
  EyeOff,
  FileCode,
  ImagePlus,
  Italic,
  Quote,
  Send,
  Strikethrough,
  Underline,
} from 'lucide-react';

// ═════════════════════════════════════════════════════════════════════════════
// SAFE DISCORD-STYLE MARKDOWN RENDERER (PURE REACT NODES — ZERO innerHTML)
// Supports: ```code block```, `inline code`, **bold**, *italic*, __underline__,
// ~~strike~~, ||spoiler|| (click to reveal), > blockquote, and - / * bullets.
// ═════════════════════════════════════════════════════════════════════════════

const SpoilerSpan: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [revealed, setRevealed] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={() => setRevealed((v) => !v)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setRevealed((v) => !v);
        }
      }}
      title={revealed ? 'Click to hide spoiler' : 'Click to reveal spoiler'}
      className={`px-1 rounded-[2px] cursor-pointer transition-colors ${
        revealed
          ? 'bg-[var(--bg-well)] text-[var(--ink-main)]'
          : 'bg-[var(--ink-main)] text-transparent select-none hover:opacity-85'
      }`}
    >
      {children}
    </span>
  );
};

function renderTextWithMentions(
  segment: string,
  keyPrefix: string,
  highlightTerms: string[]
): React.ReactNode[] {
  if (!segment.includes('@')) return [segment];
  const mentionRegex = /(^|[\s([{"'])@([A-Za-z0-9_.-]{1,32})/g;
  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = mentionRegex.exec(segment)) !== null) {
    const fullIdx = m.index;
    const prefix = m[1] || '';
    const handle = m[2];
    const atStart = fullIdx + prefix.length;
    if (atStart > last) {
      out.push(segment.slice(last, atStart));
    }
    const lower = handle.toLowerCase();
    const isDirectHit =
      lower === 'everyone' ||
      lower === 'party' ||
      highlightTerms.some((t) => t === lower || lower.startsWith(t) || t.startsWith(lower));
    out.push(
      <span
        key={`${keyPrefix}_m${idx++}`}
        className={`px-1 py-0 rounded-[2px] font-semibold ${
          isDirectHit
            ? 'bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/50'
            : 'bg-[var(--accent-soft)] text-[var(--accent)]'
        }`}
      >
        @{handle}
      </span>
    );
    last = atStart + 1 + handle.length;
  }
  if (last < segment.length) {
    out.push(segment.slice(last));
  }
  return out;
}

function renderInlineMarkdown(
  text: string,
  keyPrefix: string,
  depth = 0,
  highlightTerms: string[] = []
): React.ReactNode[] {
  if (!text || depth > 4) return [text];

  // Priority ordered token regex:
  // 1. `inline code`
  // 2. **bold**
  // 3. __underline__
  // 4. ~~strike~~
  // 5. ||spoiler||
  // 6. *italic* or _italic_
  const tokenRegex =
    /(`[^`\n]+`|\*\*[^*\n](?:[\s\S]*?[^*\n])?\*\*|__[^_\n](?:[\s\S]*?[^_\n])?__|~~[^~\n](?:[\s\S]*?[^~\n])?~~|\|\|[^|\n](?:[\s\S]*?[^|\n])?\|\||\*[^*\n]+\*)/g;

  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(
        ...renderTextWithMentions(
          text.slice(lastIdx, match.index),
          `${keyPrefix}_p${partIdx++}`,
          highlightTerms
        )
      );
    }
    const token = match[0];
    const k = `${keyPrefix}_${partIdx++}`;

    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push(
        <code
          key={k}
          className="px-1 py-0.5 text-[11px] font-mono-num bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--accent)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      nodes.push(
        <strong key={k} className="font-bold">
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1, highlightTerms)}
        </strong>
      );
    } else if (token.startsWith('__') && token.endsWith('__') && token.length >= 4) {
      nodes.push(
        <span key={k} className="underline underline-offset-2">
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1, highlightTerms)}
        </span>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~') && token.length >= 4) {
      nodes.push(
        <del key={k} className="line-through opacity-80">
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1, highlightTerms)}
        </del>
      );
    } else if (token.startsWith('||') && token.endsWith('||') && token.length >= 4) {
      nodes.push(
        <SpoilerSpan key={k}>
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1, highlightTerms)}
        </SpoilerSpan>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      nodes.push(
        <em key={k} className="italic">
          {renderInlineMarkdown(token.slice(1, -1), k, depth + 1, highlightTerms)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(
      ...renderTextWithMentions(
        text.slice(lastIdx),
        `${keyPrefix}_tail`,
        highlightTerms
      )
    );
  }
  return nodes;
}

export const MarkdownMessage: React.FC<{
  text: string;
  className?: string;
  highlightMentionTerms?: string[];
}> = ({ text, className = '', highlightMentionTerms = [] }) => {
  if (!text) return null;
  const normTerms = highlightMentionTerms
    .map((t) => t.trim().toLowerCase().replace(/\s+/g, '_'))
    .filter((t) => t.length >= 2);

  // Split out fenced code blocks ```...``` first
  const segments: { type: 'text' | 'code'; content: string }[] = [];
  const fenceRegex = /```(?:[a-zA-Z0-9_-]+\n)?([\s\S]*?)```/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = fenceRegex.exec(text)) !== null) {
    if (m.index > lastIdx) {
      segments.push({ type: 'text', content: text.slice(lastIdx, m.index) });
    }
    segments.push({ type: 'code', content: m[1].replace(/^\n+|\n+$/g, '') });
    lastIdx = fenceRegex.lastIndex;
  }
  if (lastIdx < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIdx) });
  }

  return (
    <div className={`space-y-1 break-words ${className}`}>
      {segments.map((seg, sIdx) => {
        if (seg.type === 'code') {
          return (
            <pre
              key={`c_${sIdx}`}
              className="p-2 text-[11px] font-mono-num bg-[var(--bg-well)] border border-[var(--border-line)] overflow-x-auto whitespace-pre-wrap"
            >
              <code>{seg.content}</code>
            </pre>
          );
        }

        const lines = seg.content.split('\n');
        return (
          <div key={`t_${sIdx}`} className="space-y-0.5">
            {lines.map((line, lIdx) => {
              const lk = `s${sIdx}_l${lIdx}`;
              if (line.startsWith('> ')) {
                return (
                  <div
                    key={lk}
                    className="pl-2.5 border-l-2 border-[var(--accent)] text-[var(--ink-muted)] italic"
                  >
                    {renderInlineMarkdown(line.slice(2), lk, 0, normTerms)}
                  </div>
                );
              }
              if (/^[-*]\s+/.test(line)) {
                return (
                  <div key={lk} className="flex items-start gap-1.5 pl-1">
                    <span className="text-[var(--accent)] font-bold leading-snug">•</span>
                    <span className="flex-1">
                      {renderInlineMarkdown(line.replace(/^[-*]\s+/, ''), lk, 0, normTerms)}
                    </span>
                  </div>
                );
              }
              if (line.trim() === '') {
                return <div key={lk} className="h-1.5" />;
              }
              return (
                <div key={lk} className="leading-snug">
                  {renderInlineMarkdown(line, lk, 0, normTerms)}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

// ═════════════════════════════════════════════════════════════════════════════
// DISCORD-STYLE WYSIWYM MARKDOWN CHAT COMPOSER
// ═════════════════════════════════════════════════════════════════════════════

export interface ChatMentionSuggestion {
  label: string;
  insert: string;
  sublabel?: string;
}

interface MarkdownChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onPickImageClick?: () => void;
  onDropImageFile?: (file: File) => void;
  mentionSuggestions?: ChatMentionSuggestion[];
  disabled?: boolean;
  sending?: boolean;
  hasAttachment?: boolean;
  placeholder?: string;
  maxLength?: number;
}

export const MarkdownChatComposer: React.FC<MarkdownChatComposerProps> = ({
  value,
  onChange,
  onSubmit,
  onPickImageClick,
  onDropImageFile,
  mentionSuggestions = [],
  disabled = false,
  sending = false,
  hasAttachment = false,
  placeholder = 'Write a message… (**bold**, *italic*, ||spoiler||, `code`)',
  maxLength = 2000,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<{ start: number; end: number; q: string } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const filteredMentions = mentionQuery && mentionSuggestions.length > 0
    ? mentionSuggestions
        .filter((s) => {
          const q = mentionQuery.q.toLowerCase();
          if (!q) return true;
          return (
            s.label.toLowerCase().includes(q) ||
            s.insert.toLowerCase().includes(q) ||
            (s.sublabel || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6)
    : [];

  const refreshMentionAtCursor = (text: string, cursorPos: number | null) => {
    if (mentionSuggestions.length === 0 || cursorPos === null) {
      setMentionQuery(null);
      return;
    }
    const before = text.slice(0, cursorPos);
    const m = /(?:^|[\s([{"'])@([A-Za-z0-9_.-]{0,24})$/.exec(before);
    if (m) {
      const q = m[1] || '';
      const start = cursorPos - q.length - 1;
      setMentionQuery({ start, end: cursorPos, q });
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const applyMentionSuggestion = (s: ChatMentionSuggestion) => {
    if (!mentionQuery) return;
    const token = `@${s.insert} `;
    const next = (value.slice(0, mentionQuery.start) + token + value.slice(mentionQuery.end)).slice(0, maxLength);
    const nextCaret = mentionQuery.start + token.length;
    onChange(next);
    setMentionQuery(null);
    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!onDropImageFile || disabled || sending) return;
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!dragOver) setDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    setDragOver(false);
    if (!onDropImageFile || disabled || sending) return;
    const files = Array.from(e.dataTransfer.files || []);
    const imgFile = files.find((f) => f.type.startsWith('image/'));
    if (imgFile) {
      e.preventDefault();
      onDropImageFile(imgFile);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onDropImageFile || disabled || sending) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    const file = imgItem?.getAsFile();
    if (file) {
      e.preventDefault();
      onDropImageFile(file);
    }
  };

  const wrapSelection = (before: string, after = before, placeholderText = 'text') => {
    const el = textareaRef.current;
    if (!el || disabled) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholderText;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next.slice(0, maxLength));
    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      const selStart = start + before.length;
      const selEnd = selStart + selected.length;
      textareaRef.current.setSelectionRange(selStart, selEnd);
    });
  };

  const insertLinePrefix = (prefix: string) => {
    const el = textareaRef.current;
    if (!el || disabled) return;
    const start = el.selectionStart ?? value.length;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const next = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    onChange(next.slice(0, maxLength));
    window.requestAnimationFrame(() => {
      if (!textareaRef.current) return;
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (filteredMentions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((idx) => (idx + 1) % filteredMentions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((idx) => (idx - 1 + filteredMentions.length) % filteredMentions.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        const picked = filteredMentions[mentionIndex] || filteredMentions[0];
        if (picked) applyMentionSuggestion(picked);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        wrapSelection('**');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        wrapSelection('*');
        return;
      }
      if (k === 'u') {
        e.preventDefault();
        wrapSelection('__');
        return;
      }
      if (k === 'e') {
        e.preventDefault();
        wrapSelection('`');
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && !sending && (value.trim() || hasAttachment)) {
        onSubmit();
      }
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative space-y-1.5 transition-all ${
        dragOver ? 'ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]/50 p-1' : ''
      }`}
    >
      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center border-2 border-dashed border-[var(--accent)] bg-[var(--bg-surface)]/90 text-xs font-bold text-[var(--accent)]">
          Drop image here to attach
        </div>
      )}
      {/* Live WYSIWYM Preview Bar (when toggled on and draft has content) */}
      {showPreview && value.trim() && (
        <div className="p-2 border border-[var(--accent)]/60 bg-[var(--bg-surface)] text-xs space-y-1">
          <div className="text-[9px] font-bold uppercase tracking-wider text-[var(--accent)]">
            Live Markdown Preview
          </div>
          <MarkdownMessage text={value} />
        </div>
      )}

      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)]">
        <div className="flex flex-wrap items-center gap-0.5">
          {onPickImageClick && (
            <button
              type="button"
              disabled={disabled || sending}
              onClick={onPickImageClick}
              title="Attach image (or drag & drop / paste)"
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="w-px h-3.5 bg-[var(--border-line)] mx-0.5" />
          <button
            type="button"
            disabled={disabled}
            onClick={() => wrapSelection('**')}
            title="Bold (Ctrl+B)"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => wrapSelection('*')}
            title="Italic (Ctrl+I)"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => wrapSelection('__')}
            title="Underline (Ctrl+U)"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => wrapSelection('~~')}
            title="Strikethrough"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => wrapSelection('`')}
            title="Inline Code (Ctrl+E)"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            <Code className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => wrapSelection('```\n', '\n```', 'code')}
            title="Code Block"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            <FileCode className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => insertLinePrefix('> ')}
            title="Blockquote"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => wrapSelection('||')}
            title="Spoiler (||hidden||)"
            className="px-1 py-0.5 text-[10px] font-mono-num font-bold text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer disabled:opacity-40"
          >
            ||
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowPreview((v) => !v)}
          title={showPreview ? 'Hide live preview' : 'Show live markdown preview'}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
            showPreview
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
          }`}
        >
          {showPreview ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          <span>Preview</span>
        </button>
      </div>

      {/* @Mention Autocomplete Popover */}
      {filteredMentions.length > 0 && (
        <div className="border border-[var(--accent)] bg-[var(--bg-surface)] shadow-lg text-xs divide-y divide-[var(--border-line)]">
          <div className="px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)] bg-[var(--bg-well)]">
            Mention — Tab / Enter to insert
          </div>
          {filteredMentions.map((s, idx) => (
            <button
              key={`${s.insert}_${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                applyMentionSuggestion(s);
              }}
              className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer ${
                idx === mentionIndex
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'hover:bg-[var(--bg-well)] text-[var(--ink-main)]'
              }`}
            >
              <span className="truncate">
                <span className="font-mono-num">@{s.insert}</span>
                {s.label !== s.insert && (
                  <span className="ml-1.5 text-[11px] text-[var(--ink-muted)]">({s.label})</span>
                )}
              </span>
              {s.sublabel && (
                <span className="text-[10px] font-mono-num text-[var(--ink-muted)] shrink-0">
                  {s.sublabel}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Textarea + Send */}
      <div className="flex items-end gap-1.5">
        <textarea
          ref={textareaRef}
          rows={2}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            refreshMentionAtCursor(e.target.value, e.target.selectionStart);
          }}
          onClick={(e) => refreshMentionAtCursor(e.currentTarget.value, e.currentTarget.selectionStart)}
          onKeyUp={(e) => {
            if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
              refreshMentionAtCursor(e.currentTarget.value, e.currentTarget.selectionStart);
            }
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          maxLength={maxLength}
          disabled={disabled || sending}
          placeholder={placeholder}
          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] disabled:opacity-50 resize-none leading-snug"
        />
        <button
          type="submit"
          disabled={disabled || sending || (!value.trim() && !hasAttachment)}
          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{sending ? '…' : 'Send'}</span>
        </button>
      </div>
    </div>
  );
};
