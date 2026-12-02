import { useEffect, useId } from "react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks";
import { playSound } from "@/lib/game-sound";
import { haptics } from "@/lib/haptics";
import type { HubGameProps } from "./catalog";
import { useGameLoop } from "./engine/use-game-loop";
import { useLiveState } from "./engine/use-live-state";
import {
  bop,
  HIT_SHOW_MS,
  type Hit,
  HOLES,
  MOLE_ROUND_MS,
  type Mole,
  type MoleState,
  newMoleState,
  tick,
} from "./logic/mole-bop";
import { useReportScore } from "./use-report-score";

/** How long a mole takes to rise out of its hole, and to duck back. */
const RISE_MS = 120;

/**
 * Mole Bop: thirty seconds of moles popping out of nine holes; tap one before it
 * ducks. Golden moles are worth three. Bops on touch-down, so quick fingers (several at
 * once on the wall) count; keys 1 to 9 bop the holes too.
 */
export function MoleBopGame({
  rng = Math.random,
  onScore,
}: HubGameProps & { rng?: () => number }) {
  const [state, change] = useLiveState<MoleState | null>(() => null);
  const reduceMotion = usePrefersReducedMotion();
  const done = state !== null && state.elapsedMs >= MOLE_ROUND_MS;
  const running = state !== null && !done;
  useReportScore(onScore, state?.score ?? 0, state === null || done);

  useGameLoop((dt) => {
    change((s) => (s ? tick(s, dt, rng) : s));
  }, running);

  const hit = (hole: number) => {
    const next = change((s) =>
      s && s.elapsedMs < MOLE_ROUND_MS ? bop(s, hole) : s,
    );
    if (next && next.events.length > 0) {
      for (const sound of next.events) playSound(sound);
      haptics.tap();
    }
  };

  useEffect(() => {
    if (!running) return;
    const onKey = (event: KeyboardEvent) => {
      const hole = Number(event.key) - 1;
      if (Number.isInteger(hole) && hole >= 0 && hole < HOLES) {
        event.preventDefault();
        hit(hole);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const secondsLeft = state
    ? Math.max(0, Math.ceil((MOLE_ROUND_MS - state.elapsedMs) / 1000))
    : MOLE_ROUND_MS / 1000;

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center gap-2 p-3 sm:p-4">
      <div className="flex w-full max-w-3xl shrink-0 justify-between text-xl font-semibold text-foreground lg:text-3xl">
        <span>Score: {state?.score ?? 0}</span>
        <span>{secondsLeft}s</span>
      </div>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div className="relative aspect-square h-[min(100cqw,100cqh)] w-[min(100cqw,100cqh)]">
          <div className="grid h-full w-full touch-none grid-cols-3 grid-rows-3 gap-2 rounded-3xl bg-emerald-300 p-2 sm:gap-3 sm:p-3 dark:bg-emerald-900">
            {Array.from({ length: HOLES }, (_, hole) => {
              const mole = running
                ? state.moles.find((m) => m.hole === hole)
                : undefined;
              const shown = running
                ? state.hits.filter((h) => h.hole === hole)
                : [];
              return (
                <button
                  key={hole}
                  type="button"
                  aria-label={`Hole ${hole + 1}${mole ? `, ${mole.golden ? "golden " : ""}mole` : ""}`}
                  onPointerDown={() => hit(hole)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      hit(hole);
                    }
                  }}
                  className="relative h-full w-full min-h-0 min-w-0 select-none overflow-hidden rounded-2xl focus-visible:outline-4"
                >
                  <HoleArt mole={mole} reduceMotion={reduceMotion} />
                  {shown.map((h) => (
                    <HitPop
                      key={h.id}
                      hit={h}
                      elapsedMs={state?.elapsedMs ?? 0}
                    />
                  ))}
                </button>
              );
            })}
          </div>
          {state === null && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-3xl bg-background/80 p-4 text-center">
              <p className="text-xl font-semibold text-foreground">
                Bop as many moles as you can in 30 seconds! Golden ones are
                worth 3.
              </p>
              <Button
                className="min-h-14 w-48 text-lg"
                onClick={() => change(() => newMoleState())}
              >
                Start
              </Button>
            </div>
          )}
          {done && (
            <div
              role="status"
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-3xl bg-background/85"
            >
              <p className="text-3xl font-bold text-foreground">
                Time's up! Score {state.score}
              </p>
              <Button
                className="min-h-11"
                onClick={() => change(() => newMoleState())}
              >
                Again
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** 0 (in the hole) to 1 (all the way up): rising, then ducking at the end. */
function heightOf(mole: Mole, reduceMotion: boolean): number {
  if (reduceMotion) return 1;
  return Math.min(1, mole.upMs / RISE_MS, (mole.stayMs - mole.upMs) / RISE_MS);
}

/** A hole in the grass, with its mole when one is up. Original drawing. */
function HoleArt({
  mole,
  reduceMotion,
}: {
  mole?: Mole;
  reduceMotion: boolean;
}) {
  const clipId = useId();
  const drop = mole ? (1 - heightOf(mole, reduceMotion)) * 62 : 62;
  const fur = mole?.golden ? "#f2b705" : "#8a5a33";
  const belly = mole?.golden ? "#ffe27a" : "#c79a6b";
  return (
    <svg
      viewBox="0 0 100 100"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="50" cy="80" rx="40" ry="13" fill="#3b2412" />
      <clipPath id={clipId}>
        <rect x="0" y="0" width="100" height="80" />
      </clipPath>
      {mole && (
        <g clipPath={`url(#${clipId})`}>
          <g transform={`translate(0 ${drop})`}>
            <ellipse cx="50" cy="58" rx="27" ry="31" fill={fur} />
            <ellipse cx="50" cy="68" rx="17" ry="18" fill={belly} />
            <circle cx="40" cy="47" r="4" fill="#1d1d1d" />
            <circle cx="60" cy="47" r="4" fill="#1d1d1d" />
            <circle cx="41.3" cy="45.6" r="1.3" fill="#fff" />
            <circle cx="61.3" cy="45.6" r="1.3" fill="#fff" />
            <ellipse cx="50" cy="57" rx="6.5" ry="4.8" fill="#f28db2" />
            <rect x="46" y="62" width="3.6" height="5.5" rx="1" fill="#fff" />
            <rect x="50.4" y="62" width="3.6" height="5.5" rx="1" fill="#fff" />
            <path
              d="M30 56 L40 58 M30 61 L40 60 M70 56 L60 58 M70 61 L60 60"
              stroke="#2b1a0d"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            {mole.golden && (
              <path
                d="M76 24 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z"
                fill="#fff6c2"
              />
            )}
          </g>
        </g>
      )}
      <path
        d="M10 80 A40 13 0 0 0 90 80"
        fill="none"
        stroke="#5c3a1c"
        strokeWidth="5"
      />
    </svg>
  );
}

/** "+1" rising from a bopped hole for a moment. */
function HitPop({ hit, elapsedMs }: { hit: Hit; elapsedMs: number }) {
  const age = Math.min(1, (elapsedMs - hit.atMs) / HIT_SHOW_MS);
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-1/4 text-center text-4xl font-black text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]"
      style={{
        transform: `translateY(${-age * 40}%)`,
        opacity: 1 - age,
      }}
    >
      +{hit.points}
    </span>
  );
}
