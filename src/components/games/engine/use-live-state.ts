import { useCallback, useRef, useState } from "react";

/**
 * A game's state for both the screen and the game loop. `change` applies at once to the
 * newest state (kept in a ref), so a tap and an animation frame arriving together never
 * overwrite each other, and returns the new state, so the caller can play that change's
 * sounds exactly once. The screen re-renders with it.
 */
export function useLiveState<T>(
  initial: () => T,
): [T, (change: (state: T) => T) => T] {
  const [view, setView] = useState(initial);
  const live = useRef(view);
  const change = useCallback((apply: (state: T) => T) => {
    live.current = apply(live.current);
    setView(live.current);
    return live.current;
  }, []);
  return [view, change];
}
