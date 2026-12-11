import { useEffect, useState } from "react";
import {
  type FrameStats,
  type FrameSummary,
  frameStats,
} from "./engine/frame-stats";

/** How often the meter's text changes: slow enough to read, and no cost per frame. */
const REFRESH_MS = 500;

/**
 * The hidden frame meter over a game (add `fps=1` to the address): frames per second,
 * time between frames, the longest gap, frames that missed a 60 Hz refresh, and the
 * game's own work per frame. For finding why the wall's games aren't smooth.
 */
export function FrameMeter({ stats = frameStats }: { stats?: FrameStats }) {
  const [summary, setSummary] = useState<FrameSummary | null>(null);
  useEffect(() => {
    const id = window.setInterval(
      () => setSummary(stats.summary()),
      REFRESH_MS,
    );
    return () => window.clearInterval(id);
  }, [stats]);
  return (
    <div
      role="status"
      aria-label="Frame meter"
      className="pointer-events-none fixed top-2 left-2 z-[200] rounded bg-black/80 px-3 py-2 font-mono text-lg leading-tight text-lime-300"
    >
      {summary ? (
        <>
          <div>
            {Math.round(summary.fps)} fps · {summary.frameMs.toFixed(1)} ms
          </div>
          <div>
            worst {summary.worstMs.toFixed(0)} ms · slow {summary.slow}
          </div>
          <div>
            work {summary.workAvgMs.toFixed(1)} / max{" "}
            {summary.workMaxMs.toFixed(1)} ms
          </div>
        </>
      ) : (
        "frame meter: waiting for a game"
      )}
    </div>
  );
}
