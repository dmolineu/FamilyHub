/**
 * Frame timing for the hidden frame meter (add `fps=1` to the address). On the wall a
 * 240 fps video showed Brick Breaker moving 30 times a second on a 60 Hz panel
 * (2026-12-11). The meter tells the two possible causes apart: the game's own work per
 * frame (`workMs`) against the time between frames. Small work at 30 fps points at the
 * browser's drawing and compositing, not the game.
 */

/** A frame longer than this missed a 60 Hz refresh. */
const SLOW_FRAME_MS = 20;
/** How far back the summary looks. */
const WINDOW_MS = 2000;

export interface FrameSummary {
  /** Frames per second over the window. */
  fps: number;
  /** Average time between frames. */
  frameMs: number;
  /** The longest time between two frames. */
  worstMs: number;
  /** Frames that took longer than a 60 Hz refresh. */
  slow: number;
  /** The game's own work per frame (its update and its drawing calls). */
  workAvgMs: number;
  workMaxMs: number;
}

export class FrameStats {
  private frames: { at: number; workMs: number }[] = [];

  /** One frame: its timestamp and how long the game's code ran in it. */
  record(at: number, workMs: number): void {
    this.frames.push({ at, workMs });
    const from = at - WINDOW_MS;
    while (this.frames.length > 0 && this.frames[0].at < from) {
      this.frames.shift();
    }
  }

  /** The last two seconds; null until there are two frames to compare. */
  summary(): FrameSummary | null {
    const f = this.frames;
    if (f.length < 2) return null;
    let worst = 0;
    let slow = 0;
    for (let i = 1; i < f.length; i++) {
      const gap = f[i].at - f[i - 1].at;
      worst = Math.max(worst, gap);
      if (gap > SLOW_FRAME_MS) slow++;
    }
    const span = f[f.length - 1].at - f[0].at;
    const work = f.map((x) => x.workMs);
    return {
      fps: ((f.length - 1) * 1000) / span,
      frameMs: span / (f.length - 1),
      worstMs: worst,
      slow,
      workAvgMs: work.reduce((a, b) => a + b, 0) / work.length,
      workMaxMs: Math.max(...work),
    };
  }
}

/** The page's own stats, filled by the game loop while the meter is on. */
export const frameStats = new FrameStats();

/** True when the address asks for the frame meter (`?fps=1`, or just `?fps`). */
export function fpsMeterOn(search: string): boolean {
  return new URLSearchParams(search).has("fps");
}
