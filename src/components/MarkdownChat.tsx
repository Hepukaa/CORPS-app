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

function renderInlineMarkdown(text: string, keyPrefix: string, depth = 0): React.ReactNode[] {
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
      nodes.push(text.slice(lastIdx, match.index));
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
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1)}
        </strong>
      );
    } else if (token.startsWith('__') && token.endsWith('__') && token.length >= 4) {
      nodes.push(
        <span key={k} className="underline underline-offset-2">
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1)}
        </span>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~') && token.length >= 4) {
      nodes.push(
        <del key={k} className="line-through opacity-80">
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1)}
        </del>
      );
    } else if (token.startsWith('||') && token.endsWith('||') && token.length >= 4) {
      nodes.push(
        <SpoilerSpan key={k}>
          {renderInlineMarkdown(token.slice(2, -2), k, depth + 1)}
        </SpoilerSpan>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      nodes.push(
        <em key={k} className="italic">
          {renderInlineMarkdown(token.slice(1, -1), k, depth + 1)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

export const MarkdownMessage: React.FC<{
  text: string;
  className?: string;
}> = ({ text, className = '' }) => {
  if (!text) return null;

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
                    {renderInlineMarkdown(line.slice(2), lk)}
                  </div>
                );
              }
              if (/^[-*]\s+/.test(line)) {
                return (
                  <div key={lk} className="flex items-start gap-1.5 pl-1">
                    <span className="text-[var(--accent)] font-bold leading-snug">•</span>
                    <span className="flex-1">
                      {renderInlineMarkdown(line.replace(/^[-*]\s+/, ''), lk)}
                    </span>
                  </div>
                );
              }
              if (line.trim() === '') {
                return <div key={lk} className="h-1.5" />;
              }
              return (
                <div key={lk} className="leading-snug">
                  {renderInlineMarkdown(line, lk)}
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

interface MarkdownChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onPickImageClick?: () => void;
  onDropImageFile?: (file: File) => void;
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
  disabled = false,
  sending = false,
  hasAttachment = false,
  placeholder = 'Write a message… (**bold**, *italic*, ||spoiler||, `code`)',
  maxLength = 2000,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [dragOver, setDragOver] = useState(false);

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

      {/* Textarea + Send */}
      <div className="flex items-end gap-1.5">
        <textarea
          ref={textareaRef}
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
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
