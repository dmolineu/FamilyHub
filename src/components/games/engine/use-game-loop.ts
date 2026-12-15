import { createContext, useContext, useEffect, useRef } from "react";
import { type FrameStats, fpsMeterOn, frameStats } from "./frame-stats";

/** Where frames are recorded: the page's stats while the frame meter is on (`?fps=1`). */
const defaultStats =
  typeof window !== "undefined" && fpsMeterOn(window.location.search)
    ? frameStats
    : null;

/**
 * True while the game waits paused, e.g. on "Time's up! Add time?" (user, 2026-12-14).
 * Every game's loop stands still meanwhile, without each game knowing about it.
 */
export const GamePausedContext = createContext(false);

/**
 * The longest step one frame may take. After a stall (a busy Pi, a tab in the
 * background) the game carries on from where it was, slowed for a moment, instead of
 * jumping: a ball doesn't pass through a wall and fruit doesn't vanish.
 */
export const MAX_FRAME_MS = 50;

/** Milliseconds to move the game on between two frame times; 0 for the first frame. */
export function frameStep(prev: number | null, now: number): number {
  if (prev === null) return 0;
  return Math.min(MAX_FRAME_MS, Math.max(0, now - prev));
}

/**
 * Runs `onFrame(dtMs)` on every screen refresh while `running`. The newest `onFrame` is
 * used each frame, so a game can pass a fresh closure on every render without restarting
 * the loop. With `stats`, each frame's time and the time `onFrame` took are recorded
 * for the frame meter.
 */
export function useGameLoop(
  onFrame: (dtMs: number) => void,
  running: boolean,
  stats: FrameStats | null = defaultStats,
): void {
  const paused = useContext(GamePausedContext);
  const on = running && !paused;
  const latest = useRef(onFrame);
  useEffect(() => {
    latest.current = onFrame;
  });

  useEffect(() => {
    if (!on) return;
    let handle = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const dt = frameStep(prev, now);
      prev = now;
      if (stats) {
        const started = performance.now();
        if (dt > 0) latest.current(dt);
        stats.record(now, performance.now() - started);
      } else if (dt > 0) latest.current(dt);
      handle = window.requestAnimationFrame(frame);
    };
    handle = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(handle);
  }, [on, stats]);
}
