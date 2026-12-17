import { useCallback, useEffect, useState } from 'react';

export type PortraitFitMode = 'cover' | 'contain';

const PORTRAIT_FIT_STORAGE_KEY = '3g3_corps_portrait_fit_mode_v1';
const PORTRAIT_FIT_EVENT = '3g3-portrait-fit-mode-change';

export function readStickyPortraitFitMode(): PortraitFitMode {
  if (typeof window === 'undefined') return 'cover';
  try {
    const raw = window.localStorage.getItem(PORTRAIT_FIT_STORAGE_KEY);
    return raw === 'contain' ? 'contain' : 'cover';
  } catch {
    return 'cover';
  }
}

export function writeStickyPortraitFitMode(mode: PortraitFitMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PORTRAIT_FIT_STORAGE_KEY, mode);
    window.dispatchEvent(new CustomEvent<PortraitFitMode>(PORTRAIT_FIT_EVENT, { detail: mode }));
  } catch {
    // ignore storage errors
  }
}

export function useStickyPortraitFitMode(): [
  PortraitFitMode,
  (next: PortraitFitMode | ((prev: PortraitFitMode) => PortraitFitMode)) => void
] {
  const [mode, setModeState] = useState<PortraitFitMode>(() => readStickyPortraitFitMode());

  useEffect(() => {
    const onCustom = (e: Event) => {
      const custom = e as CustomEvent<PortraitFitMode>;
      if (custom.detail === 'cover' || custom.detail === 'contain') {
        setModeState(custom.detail);
      } else {
        setModeState(readStickyPortraitFitMode());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === PORTRAIT_FIT_STORAGE_KEY) {
        setModeState(readStickyPortraitFitMode());
      }
    };
    window.addEventListener(PORTRAIT_FIT_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(PORTRAIT_FIT_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setMode = useCallback(
    (next: PortraitFitMode | ((prev: PortraitFitMode) => PortraitFitMode)) => {
      setModeState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        const normalized: PortraitFitMode = resolved === 'contain' ? 'contain' : 'cover';
        writeStickyPortraitFitMode(normalized);
        return normalized;
      });
    },
    []
  );

  return [mode, setMode];
}
