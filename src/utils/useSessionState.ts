import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * React state hook backed by `window.sessionStorage`.
 * Preserves UI calculator & compendium selections when switching workspace tabs,
 * and resets cleanly when the browser tab / app session closes.
 */
export function useSessionState<T>(
  storageKey: string,
  initialValue: T | (() => T)
): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const raw = window.sessionStorage.getItem(storageKey);
        if (raw !== null) {
          return JSON.parse(raw) as T;
        }
      }
    } catch {
      // Ignore storage read / JSON parse errors and fall back to initialValue
    }
    return typeof initialValue === 'function'
      ? (initialValue as () => T)()
      : initialValue;
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(storageKey, JSON.stringify(state));
      }
    } catch {
      // Ignore storage quota or serialization errors
    }
  }, [storageKey, state]);

  return [state, setState];
}
