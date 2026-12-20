import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { HelpTooltip } from './HelpTooltip';

export const GroupHeader: React.FC<{ title: string }> = ({ title }) => (
  <div className="text-xs font-semibold text-[var(--accent)] pt-3 pb-1 mt-2 border-t border-[var(--border-line)] first:mt-0 first:pt-0 first:border-t-0">
    {title}
  </div>
);

export const CollapsibleGroup: React.FC<{
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mt-2 pt-2 border-t border-[var(--border-line)]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full min-h-[42px] sm:min-h-0 flex items-center justify-between py-1.5 sm:py-1 text-xs font-semibold text-[var(--accent)] cursor-pointer text-left touch-manipulation"
      >
        <span className="pr-2">{title}</span>
        {open ? <ChevronDown className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" /> : <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />}
      </button>
      {open && <div className="pt-1 space-y-0.5 sm:space-y-0">{children}</div>}
    </div>
  );
};

function toFiniteNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Strip redundant leading zeros like "05" -> "5" or "-05" -> "-5" while preserving "0.", "-0.", "0" */
export function stripLeadingZeros(raw: string): string {
  if (raw === '' || raw === '-' || raw === '.' || raw === '-.' || raw === '0' || raw === '-0') return raw;
  if (raw.startsWith('-0') && raw.length > 2 && raw[2] !== '.') {
    return '-' + raw.slice(2).replace(/^0+(?=\d)/, '');
  }
  if (raw.startsWith('0') && raw.length > 1 && raw[1] !== '.') {
    return raw.slice(1).replace(/^0+(?=\d)/, '');
  }
  return raw;
}

/**
 * Draft-aware numeric input:
 * - Deleting the last digit leaves the input truly empty (shows muted placeholder="0", never snaps "0" back in).
 * - Typing into a zeroed field never produces "05" or "50".
 * - External changes (presets / Load / Reset) sync automatically when not focused.
 * - ArrowUp / ArrowDown & clickable up/down stepper arrows step cleanly on desktop, touch & keyboard.
 */
function useNumericDraft(
  value: number,
  onChange: (n: number) => void,
  step: number,
  min?: number,
  max?: number,
  showZero = false,
  fallback?: number
) {
  const safeValue = toFiniteNum(value);
  const canBlankZero = !showZero && (min === undefined || min <= 0);
  const formatDisplay = (v: number | null) => {
    if (v === null) return '';
    if (v === 0 && canBlankZero) return '';
    return String(v);
  };

  const initialText = formatDisplay(safeValue);
  const [text, setText] = useState<string>(initialText);
  const textRef = useRef<string>(initialText);
  const isFocusedRef = useRef<boolean>(false);
  const lastEmitted = useRef<number | null>(safeValue);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const stepRef = useRef(step);
  stepRef.current = Number.isFinite(step) && step > 0 ? step : 1;
  const minRef = useRef(min);
  minRef.current = min;
  const maxRef = useRef(max);
  maxRef.current = max;
  const showZeroRef = useRef(showZero);
  showZeroRef.current = showZero;
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;

  const holdTimeout = useRef<number | null>(null);
  const holdInterval = useRef<number | null>(null);
  const lastPointerStepAt = useRef<number>(0);

  const stopHold = () => {
    if (holdTimeout.current !== null) {
      window.clearTimeout(holdTimeout.current);
      holdTimeout.current = null;
    }
    if (holdInterval.current !== null) {
      window.clearInterval(holdInterval.current);
      holdInterval.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopHold();
    };
  }, []);

  useEffect(() => {
    if (isFocusedRef.current) return;
    const nextVal = toFiniteNum(value);
    const allowBlank = !showZeroRef.current && (minRef.current === undefined || minRef.current <= 0);
    if (!Object.is(nextVal, lastEmitted.current) || (nextVal === 0 && allowBlank && textRef.current !== '')) {
      lastEmitted.current = nextVal;
      const nextText = nextVal === null ? '' : nextVal === 0 && allowBlank ? '' : String(nextVal);
      textRef.current = nextText;
      setText(nextText);
    }
  }, [value, showZero]);

  const allowNeg = min === undefined || min < 0;

  const handleFocus = () => {
    isFocusedRef.current = true;
    const cur = toFiniteNum(value);
    const allowBlank = !showZeroRef.current && (minRef.current === undefined || minRef.current <= 0);
    if (cur === 0 && allowBlank && textRef.current !== '') {
      textRef.current = '';
      setText('');
    }
  };

  const handleChange = (rawIn: string) => {
    const pat = allowNeg ? /^-?\d*\.?\d*$/ : /^\d*\.?\d*$/;
    if (!pat.test(rawIn)) return;
    const raw = stripLeadingZeros(rawIn);
    textRef.current = raw;
    setText(raw);
    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
      // Keep the field cleanly empty while the user is erasing/typing; commit on blur/Enter.
      return;
    }
    const n = parseFloat(raw);
    if (Number.isFinite(n)) {
      lastEmitted.current = n;
      onChangeRef.current(n);
    }
  };

  const stepBy = (dir: 1 | -1) => {
    const raw = textRef.current;
    const parsed = raw === '' || raw === '-' || raw === '.' || raw === '-.' ? 0 : parseFloat(raw);
    const cur = Number.isFinite(parsed) ? parsed : (toFiniteNum(value) ?? 0);
    const s = stepRef.current;
    let next = Math.round((cur + dir * s) * 10000) / 10000;
    if (minRef.current !== undefined && next < minRef.current) next = minRef.current;
    if (maxRef.current !== undefined && next > maxRef.current) next = maxRef.current;
    const allowBlank = !showZeroRef.current && (minRef.current === undefined || minRef.current <= 0);
    const nextStr = next === 0 && allowBlank ? '' : String(next);
    lastEmitted.current = next;
    textRef.current = nextStr;
    setText(nextStr);
    onChangeRef.current(next);
  };

  const startHold = (dir: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    stopHold();
    lastPointerStepAt.current = performance.now();
    stepBy(dir);

    const endGlobal = () => {
      lastPointerStepAt.current = performance.now();
      stopHold();
      window.removeEventListener('pointerup', endGlobal);
      window.removeEventListener('pointercancel', endGlobal);
      window.removeEventListener('blur', endGlobal);
    };
    window.addEventListener('pointerup', endGlobal);
    window.addEventListener('pointercancel', endGlobal);
    window.addEventListener('blur', endGlobal);

    holdTimeout.current = window.setTimeout(() => {
      holdInterval.current = window.setInterval(() => stepBy(dir), 70);
    }, 380);
  };

  const handleClickStep = (dir: 1 | -1) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (performance.now() - lastPointerStepAt.current > 250) {
      stepBy(dir);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepBy(-1);
    } else if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    const raw = textRef.current;
    const allowBlank = !showZeroRef.current && (minRef.current === undefined || minRef.current <= 0);
    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
      const fb =
        fallbackRef.current !== undefined
          ? fallbackRef.current
          : minRef.current !== undefined && minRef.current > 0
            ? minRef.current
            : 0;
      const norm = fb === 0 && allowBlank ? '' : String(fb);
      lastEmitted.current = fb;
      textRef.current = norm;
      setText(norm);
      if (fb !== value) onChangeRef.current(fb);
      return;
    }
    let n = parseFloat(raw);
    if (!Number.isFinite(n)) {
      const fb =
        fallbackRef.current !== undefined
          ? fallbackRef.current
          : minRef.current !== undefined && minRef.current > 0
            ? minRef.current
            : 0;
      const norm = fb === 0 && allowBlank ? '' : String(fb);
      lastEmitted.current = fb;
      textRef.current = norm;
      setText(norm);
      if (fb !== value) onChangeRef.current(fb);
      return;
    }
    if (minRef.current !== undefined && n < minRef.current) n = minRef.current;
    if (maxRef.current !== undefined && n > maxRef.current) n = maxRef.current;
    const norm = n === 0 && allowBlank ? '' : String(n);
    lastEmitted.current = n;
    textRef.current = norm;
    setText(norm);
    if (n !== value) onChangeRef.current(n);
  };

  return { text, handleFocus, handleChange, handleKeyDown, handleBlur, startHold, stopHold, handleClickStep };
}

/** Compact inline draft-aware numeric input (no auto-"0" insertion, leading zeros stripped, clamps on blur) */
export const CompactNumInput: React.FC<{
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  allowFloat?: boolean;
  showZero?: boolean;
  fallback?: number;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
}> = ({
  value,
  onChange,
  min,
  max,
  step = 1,
  allowFloat = false,
  showZero = false,
  fallback,
  placeholder,
  className = '',
  ariaLabel,
  title,
  disabled,
  style,
}) => {
  const { text, handleFocus, handleChange, handleKeyDown, handleBlur } = useNumericDraft(
    value,
    (n) => onChange(allowFloat ? n : Math.round(n)),
    step,
    min,
    max,
    showZero,
    fallback
  );
  const ph = placeholder ?? (fallback !== undefined ? String(fallback) : min !== undefined && min > 0 ? String(min) : '0');
  return (
    <input
      type="text"
      inputMode={allowFloat ? 'decimal' : 'numeric'}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      placeholder={ph}
      value={text}
      onFocus={handleFocus}
      onChange={(e) => {
        const v = e.target.value;
        if (!allowFloat && v.includes('.')) return;
        handleChange(v);
      }}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      className={className}
      style={style}
    />
  );
};

const StepperButtons: React.FC<{
  disabled?: boolean;
  startHold: (dir: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => void;
  stopHold: () => void;
  handleClickStep: (dir: 1 | -1) => (e: React.MouseEvent<HTMLButtonElement>) => void;
}> = ({ disabled, startHold, stopHold, handleClickStep }) => (
  <div className="flex flex-col border-l border-[var(--border-line)] shrink-0 w-7 sm:w-5 select-none touch-manipulation">
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      aria-label="Increase value"
      onPointerDown={startHold(1)}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onClick={handleClickStep(1)}
      className="flex-1 flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] hover:text-[var(--ink-main)] border-b border-[var(--border-line)] disabled:opacity-40 cursor-pointer touch-manipulation"
    >
      <svg viewBox="0 0 8 5" className="w-2.5 h-2 sm:w-2 sm:h-1.5 fill-current pointer-events-none" aria-hidden="true">
        <path d="M4 0L8 5H0z" />
      </svg>
    </button>
    <button
      type="button"
      tabIndex={-1}
      disabled={disabled}
      aria-label="Decrease value"
      onPointerDown={startHold(-1)}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onClick={handleClickStep(-1)}
      className="flex-1 flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] active:bg-[var(--bg-hover)] hover:text-[var(--ink-main)] disabled:opacity-40 cursor-pointer touch-manipulation"
    >
      <svg viewBox="0 0 8 5" className="w-2.5 h-2 sm:w-2 sm:h-1.5 fill-current pointer-events-none" aria-hidden="true">
        <path d="M4 5L0 0H8z" />
      </svg>
    </button>
  </div>
);

export const NumField: React.FC<{
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  tipKey?: string;
}> = ({ label, value, onChange, step = 1, min, max, tipKey }) => {
  const { text, handleFocus, handleChange, handleKeyDown, handleBlur, startHold, stopHold, handleClickStep } = useNumericDraft(
    value,
    onChange,
    step,
    min,
    max
  );
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <HelpTooltip label={label} tipKey={tipKey}>
      <div className="flex items-center justify-between gap-2 sm:gap-3 py-1.5 sm:py-1 text-xs min-w-0 max-w-full">
        <span
          onClick={() => inputRef.current?.focus()}
          className="text-[var(--ink-main)] cursor-default hover:text-[var(--accent)] transition-colors leading-snug min-w-0 break-words"
        >
          {label}
        </span>
        <div className="w-28 sm:w-32 shrink-0 min-h-[40px] sm:min-h-0 flex items-stretch bg-[var(--bg-surface)] border border-[var(--border-line)] focus-within:border-[var(--accent)]">
          <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={text}
            onFocus={handleFocus}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            className="w-full min-w-0 px-2 py-1.5 sm:py-1 font-mono-num text-base sm:text-xs bg-transparent text-[var(--ink-main)] placeholder:text-[var(--ink-muted)] placeholder:opacity-50 focus:outline-none"
          />
          <StepperButtons startHold={startHold} stopHold={stopHold} handleClickStep={handleClickStep} />
        </div>
      </div>
    </HelpTooltip>
  );
};

export const MiniNumField: React.FC<{
  label: string;
  value: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  step?: number;
  min?: number;
  tipKey?: string;
}> = ({ label, value, onChange, disabled, step = 1, min = 0, tipKey }) => {
  const { text, handleFocus, handleChange, handleKeyDown, handleBlur, startHold, stopHold, handleClickStep } = useNumericDraft(
    value,
    onChange,
    step,
    min
  );
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <HelpTooltip label={label} tipKey={tipKey}>
      <div className="flex flex-col text-[11px] text-[var(--ink-muted)] min-w-0 max-w-full">
        <span onClick={() => !disabled && inputRef.current?.focus()} className="truncate">{label}</span>
        <div
          className={`mt-0.5 min-h-[40px] sm:min-h-0 flex items-stretch bg-[var(--bg-surface)] border border-[var(--border-line)] focus-within:border-[var(--accent)] min-w-0 ${
            disabled ? 'opacity-40' : ''
          }`}
        >
          <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            placeholder="0"
            disabled={disabled}
            value={text}
            onFocus={handleFocus}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            className="w-full min-w-0 px-1.5 py-1.5 sm:py-1 font-mono-num text-base sm:text-xs bg-transparent text-[var(--ink-main)] placeholder:text-[var(--ink-muted)] placeholder:opacity-50 focus:outline-none"
          />
          <StepperButtons disabled={disabled} startHold={startHold} stopHold={stopHold} handleClickStep={handleClickStep} />
        </div>
      </div>
    </HelpTooltip>
  );
};

export const SelField: React.FC<{
  label: string;
  value: string | number;
  options: [string | number, string][];
  onChange: (val: string) => void;
  tipKey?: string;
}> = ({ label, value, options, onChange, tipKey }) => (
  <HelpTooltip label={label} tipKey={tipKey}>
    <label className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-3 py-1.5 sm:py-1 text-xs min-w-0 max-w-full">
      <span className="text-[var(--ink-main)] hover:text-[var(--accent)] transition-colors leading-snug min-w-0 break-words">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full max-w-full min-w-0 sm:w-48 sm:shrink-0 min-h-[42px] sm:min-h-0 px-2 py-1.5 sm:py-1 text-base sm:text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
      >
        {options.map(([val, txt]) => (
          <option key={String(val)} value={val}>
            {txt}
          </option>
        ))}
      </select>
    </label>
  </HelpTooltip>
);

export const CheckField: React.FC<{
  label: string;
  checked: boolean;
  onChange: (c: boolean) => void;
  tipKey?: string;
}> = ({ label, checked, onChange, tipKey }) => (
  <HelpTooltip label={label} tipKey={tipKey}>
    <label className="min-h-[40px] sm:min-h-0 flex items-center justify-between gap-3 py-1.5 sm:py-1 text-xs cursor-pointer touch-manipulation min-w-0 max-w-full">
      <span className="text-[var(--ink-main)] hover:text-[var(--accent)] transition-colors leading-snug min-w-0 break-words">
        {label}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-5 h-5 sm:w-4 sm:h-4 shrink-0 accent-[var(--accent)] cursor-pointer"
      />
    </label>
  </HelpTooltip>
);
