import { useCallback, useRef, useState } from "react";

/**
 * A game's state for both the screen and the game loop. `change` applies at once to the
 * newest state (kept in a ref), so a tap and an animation frame arriving together never
 * overwrite each other, and returns the new state, so the caller can play that change's
 * sounds exactly once.
 *
 * Without `viewKey`, every change re-renders. With it, the screen re-renders only when
 * the key changes: a canvas game keys on what the page shows outside the canvas (score,
 * lives, game over), and its loop paints the canvas itself. Re-rendering on every frame
 * made the wall's Pi stutter (2026-12-09).
 */
export function useLiveState<T>(
  initial: () => T,
  viewKey?: (state: T) => string,
): [T, (change: (state: T) => T) => T] {
  const [view, setView] = useState(initial);
  const live = useRef(view);
  const keyRef = useRef<string | null>(null);
  if (keyRef.current === null && viewKey) keyRef.current = viewKey(view);
  const keyFn = useRef(viewKey);
  keyFn.current = viewKey;
  const change = useCallback((apply: (state: T) => T) => {
    live.current = apply(live.current);
    const key = keyFn.current?.(live.current);
    if (key === undefined || key !== keyRef.current) {
      keyRef.current = key ?? null;
      setView(live.current);
    }
    return live.current;
  }, []);
  return [view, change];
}
