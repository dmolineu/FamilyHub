import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks";
import { playSound } from "@/lib/game-sound";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { HubGameProps } from "./catalog";
import { usePlayfield } from "./engine/playfield";
import { useGameLoop } from "./engine/use-game-loop";
import { useLiveState } from "./engine/use-live-state";
import {
  drawGameIcon,
  drawHeroSprite,
  type HeroPose,
  type KidHero,
  useKidHeroes,
} from "./kid-heroes";
import type { HeroSlot } from "./logic/tag-team-dash";
import {
  CATCHER_Y,
  catcherAt,
  catcherLane,
  DROP_HERO_SIZE,
  DROP_ROUND_MS,
  DROP_WORLD,
  type DropMode,
  type DropState,
  dropWinnerText,
  laneDividers,
  moveCatcher,
  newDropState,
  tickDrop,
} from "./logic/treasure-drop";
import { useReportScore } from "./use-report-score";

const HERO_SIZE = DROP_HERO_SIZE;
const KEY_SPEED = 0.085;

function secondsLeftOf(s: DropState | null): number {
  return s
    ? Math.max(0, Math.ceil((DROP_ROUND_MS - s.elapsedMs) / 1000))
    : DROP_ROUND_MS / 1000;
}

/**
 * Opaque sky & grassy park painted once into StillLayer (switches once for Frenzy!),
 * with a faint line between each player's lane. The lines live here, not in the
 * per-frame paint, so they cost nothing on the wall's Pi.
 */
export function paintDropStill(
  ctx: CanvasRenderingContext2D,
  frenzy: boolean,
  lanes = 1,
) {
  const { w, h } = DROP_WORLD;
  const sky = ctx.createLinearGradient(0, 0, 0, CATCHER_Y);
  if (frenzy) {
    sky.addColorStop(0, "#7c3aed");
    sky.addColorStop(1, "#fb923c");
  } else {
    sky.addColorStop(0, "#0284c7");
    sky.addColorStop(1, "#bae6fd");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);

  // Soft hills + park lawn
  ctx.fillStyle = frenzy ? "#a855f7" : "#4ade80";
  ctx.beginPath();
  ctx.moveTo(-w, CATCHER_Y);
  ctx.quadraticCurveTo(w * 0.3, CATCHER_Y - 14, w * 0.6, CATCHER_Y);
  ctx.quadraticCurveTo(w * 0.85, CATCHER_Y - 12, w * 1.2, CATCHER_Y);
  ctx.lineTo(2 * w, CATCHER_Y);
  ctx.lineTo(2 * w, 2 * h);
  ctx.lineTo(-w, 2 * h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = frenzy ? "#6d28d9" : "#16a34a";
  ctx.fillRect(-w, CATCHER_Y, 3 * w, 2 * h);
  ctx.fillStyle = frenzy ? "#facc15" : "#15803d";
  ctx.fillRect(-w, CATCHER_Y, 3 * w, 1.8);

  const dividerW = 0.6;
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  for (const x of laneDividers(lanes)) {
    ctx.fillRect(x - dividerW / 2, 0, dividerW, h);
  }
}

const LABEL_W = 24;
const LABEL_H = 6;
const LABEL_TOP_Y = 2.2;
/** Pixels per world unit in the cached labels: sharp on the wall's 2560-wide panel. */
const LABEL_PX_PER_UNIT = 16;
/** One label per hero slot: its cache key and image, replaced when the score or color changes. */
const labelCache = new Map<
  HeroSlot,
  { key: string; canvas: HTMLCanvasElement | null }
>();

/** A lane score pill (dark rounded box, hero-colored border, white text) with its top-left at (0, 0). */
function paintScoreLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  colorHex: string,
) {
  ctx.fillStyle = "rgba(15,23,42,0.78)";
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.roundRect(0.3, 0.3, LABEL_W - 0.6, LABEL_H - 0.6, 2.2);
  ctx.fill();
  ctx.stroke();
  ctx.font = "bold 4px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, LABEL_W / 2, LABEL_H / 2 + 0.1);
}

/**
 * The hero's lane score label as a cached image, redrawn only when its text or color changes.
 *
 * Why: on the wall's Pi, three rounded boxes with text drawn fresh every frame held
 * Sibling Vs at 38 fps while Team Co-op ran at 60 (measured on hubpi 2026-12-13).
 * Null where no canvas can be made (the caller then draws directly).
 */
function scoreLabel(
  slot: HeroSlot,
  text: string,
  colorHex: string,
): HTMLCanvasElement | null {
  const key = `${colorHex}|${text}`;
  const hit = labelCache.get(slot);
  if (hit && hit.key === key) return hit.canvas;
  let canvas: HTMLCanvasElement | null = null;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = Math.ceil(LABEL_W * LABEL_PX_PER_UNIT);
    c.height = Math.ceil(LABEL_H * LABEL_PX_PER_UNIT);
    const g = c.getContext("2d");
    if (g) {
      g.scale(LABEL_PX_PER_UNIT, LABEL_PX_PER_UNIT);
      paintScoreLabel(g, text, colorHex);
      canvas = c;
    }
  }
  labelCache.set(slot, { key, canvas });
  return canvas;
}

/** Paints one frame's moving things (falling drops, heroes, Vs score labels, pops) over the still backdrop. */
export function paintDropMoving(
  ctx: CanvasRenderingContext2D,
  s: DropState,
  heroes: [KidHero, KidHero, KidHero],
  reduceMotion: boolean,
) {
  // Falling treasures and silly hazards
  for (const d of s.drops) {
    drawGameIcon(ctx, d.kind, d.slot, d.x, d.y, d.kind === "star" ? 8 : 9.8);
  }

  // Active catchers, each in their own lane, facing the way they last slid
  for (const c of s.catchers) {
    const hero = heroes[c.slot];
    const pose: HeroPose =
      c.oopsMs > 0 ? "oops" : c.cheerMs > 0 ? "jump" : "run";
    const wobble =
      !reduceMotion && c.oopsMs > 0 ? Math.sin(c.oopsMs / 40) * 0.22 : 0;
    const hop = !reduceMotion && c.cheerMs > 0 ? -2.2 : 0;

    // Color ring on the grass under each hero so kids spot their spot immediately
    ctx.fillStyle = hero.colorHex;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(c.x, CATCHER_Y + 1, 7.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    drawHeroSprite(
      ctx,
      hero,
      pose,
      c.x,
      CATCHER_Y + hop,
      HERO_SIZE,
      wobble,
      c.facing === -1,
    );

    // When 2+ kids play, show each player's live score centered at the top of their lane
    if (s.catchers.length >= 2) {
      const lane = catcherLane(s, c.slot);
      const text = `${hero.name.slice(0, 6)} ${c.score}`;
      const left = (lane.left + lane.right) / 2 - LABEL_W / 2;
      const top = LABEL_TOP_Y;
      const label = scoreLabel(c.slot, text, hero.colorHex);
      if (label) {
        ctx.drawImage(label, left, top, LABEL_W, LABEL_H);
      } else {
        ctx.save();
        ctx.translate(left, top);
        paintScoreLabel(ctx, text, hero.colorHex);
        ctx.restore();
      }
    }
  }

  // Floating +10 / 2x! +20 / OOPS! pops
  if (s.pops.length > 0) {
    ctx.font = "bold 4.4px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of s.pops) {
      ctx.fillStyle = "#111827";
      ctx.fillText(p.text, p.x + 0.3, p.y + 0.3);
      ctx.fillStyle = p.text.startsWith("OOPS") ? "#fca5a5" : "#fef08a";
      ctx.fillText(p.text, p.x, p.y);
    }
  }
}

export function dropViewKey(s: DropState | null): string {
  if (!s) return "none";
  return [
    s.mode,
    s.teamScore,
    secondsLeftOf(s),
    s.frenzy,
    s.elapsedMs >= DROP_ROUND_MS,
    s.catchers.map((c) => c.score).join(","),
  ].join("|");
}

/**
 * Treasure Drop: 1 to 3 kids stand at the wall (or 1 solo) dragging their cartoon heroes
 * to catch falling stars and 2x themed treasures while dodging silly hazards.
 */
export function TreasureDropGame({
  onScore,
  playerMemberId,
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const { heroes, startSlot } = useKidHeroes(playerMemberId);
  const [selected, setSelected] = useState<HeroSlot[]>([startSlot]);
  const [mode, setMode] = useState<DropMode>("coop");
  const [state, change] = useLiveState<DropState | null>(
    () => null,
    dropViewKey,
  );
  const { canvasRef, drawLayers, pointFrom } = usePlayfield(DROP_WORLD);
  const reduceMotion = usePrefersReducedMotion();
  /** Active finger -> the catcher of the lane it first touched. */
  const pointers = useRef(new Map<number, HeroSlot>());
  const heldKeys = useRef(new Set<string>());

  const done = state !== null && state.elapsedMs >= DROP_ROUND_MS;
  const running = state !== null && !done;
  const activeMode = state?.mode ?? mode;
  // Team Co-op posts to the family leaderboard; Sibling Vs is an unscored party race.
  useReportScore(
    activeMode === "coop" ? onScore : undefined,
    state?.teamScore ?? 0,
    state === null || done,
  );

  const paint = useCallback(
    (s: DropState) =>
      drawLayers(
        `${s.frenzy ? "drop-frenzy" : "drop-normal"}-${s.catchers.length}`,
        (ctx) => paintDropStill(ctx, s.frenzy, s.catchers.length),
        (ctx) => paintDropMoving(ctx, s, heroes, reduceMotion),
      ),
    [drawLayers, heroes, reduceMotion],
  );

  useGameLoop((dt) => {
    const next = change((s) => {
      if (!s) return s;
      let moved = s;
      if (heldKeys.current.has("ArrowLeft") && moved.catchers[0]) {
        moved = moveCatcher(
          moved,
          moved.catchers[0].slot,
          moved.catchers[0].x - KEY_SPEED * dt,
        );
      }
      if (heldKeys.current.has("ArrowRight") && moved.catchers[0]) {
        moved = moveCatcher(
          moved,
          moved.catchers[0].slot,
          moved.catchers[0].x + KEY_SPEED * dt,
        );
      }
      if (heldKeys.current.has("a") && moved.catchers[1]) {
        moved = moveCatcher(
          moved,
          moved.catchers[1].slot,
          moved.catchers[1].x - KEY_SPEED * dt,
        );
      }
      if (heldKeys.current.has("d") && moved.catchers[1]) {
        moved = moveCatcher(
          moved,
          moved.catchers[1].slot,
          moved.catchers[1].x + KEY_SPEED * dt,
        );
      }
      return tickDrop(moved, dt, rng);
    });
    if (!next) return;
    if (next.events.length > 0) {
      for (const sound of next.events) playSound(sound);
      haptics.tap();
    }
    paint(next);
  }, running);

  useEffect(() => {
    if (state) paint(state);
  }, [state, paint]);

  useEffect(() => {
    if (!running) {
      heldKeys.current.clear();
      return;
    }
    const down = (e: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "a", "d"].includes(e.key)) {
        e.preventDefault();
        heldKeys.current.add(e.key);
      }
    };
    const up = (e: KeyboardEvent) => heldKeys.current.delete(e.key);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [running]);

  const toggleHero = (slot: HeroSlot) => {
    setSelected((prev) => {
      if (prev.includes(slot)) {
        return prev.length > 1 ? prev.filter((s) => s !== slot) : prev;
      }
      return [...prev, slot].sort((a, b) => a - b) as HeroSlot[];
    });
  };

  const start = (
    slots: HeroSlot[] = selected,
    chosenMode: DropMode = slots.length < 2 ? "coop" : mode,
  ) => {
    pointers.current.clear();
    change(() => newDropState({ activeSlots: slots, mode: chosenMode }));
  };

  const pointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!running || !state) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const { x } = pointFrom(event);
    const slot = catcherAt(state, x);
    if (slot === null) return;
    pointers.current.set(event.pointerId, slot);
    change((s) => (s ? moveCatcher(s, slot, x) : s));
  };

  const pointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const slot = pointers.current.get(event.pointerId);
    if (slot === undefined || !running) return;
    const { x } = pointFrom(event);
    change((s) => (s ? moveCatcher(s, slot, x) : s));
  };

  const pointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(event.pointerId);
  };

  const secondsLeft = secondsLeftOf(state);
  const heroNames: [string, string, string] = [
    heroes[0].name,
    heroes[1].name,
    heroes[2].name,
  ];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-lg font-semibold text-foreground lg:text-2xl">
        <span>
          {activeMode === "vs"
            ? "Sibling Vs"
            : `Score: ${state?.teamScore ?? 0}`}
        </span>
        {state?.frenzy && !done && (
          <span className="text-amber-500">Star Frenzy! ✨</span>
        )}
        <span>{secondsLeft}s</span>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-sky-950">
        <canvas
          ref={canvasRef}
          aria-label="Treasure Drop play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
        />

        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/55 p-4 text-center">
            <p className="text-lg font-semibold text-white">
              Tap 1, 2, or 3 kids to play! Catch your matching treasure for 2×
              points and dodge the mud splats.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {heroes.map((h) => {
                const on = selected.includes(h.slot);
                return (
                  <button
                    key={h.slot}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleHero(h.slot)}
                    className={cn(
                      "flex min-h-24 min-w-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2 transition",
                      on
                        ? "border-amber-300 bg-white/20 text-white scale-[1.03]"
                        : "border-white/25 bg-black/30 text-white/60",
                    )}
                  >
                    <div
                      className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-white"
                      style={{ backgroundColor: h.colorHex }}
                    >
                      {h.portraitSrc ? (
                        <img
                          src={h.portraitSrc}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-xl font-bold text-white">
                          {h.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-bold">{h.name}</span>
                    <span className="text-xs opacity-85">{h.itemLabel}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                variant={mode === "coop" ? "default" : "outline"}
                className="min-h-11"
                onClick={() => setMode("coop")}
              >
                Team Co-op
              </Button>
              <Button
                type="button"
                variant={mode === "vs" ? "default" : "outline"}
                className="min-h-11"
                disabled={selected.length < 2}
                onClick={() => setMode("vs")}
              >
                Sibling Vs
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="min-h-11"
                onClick={() => setSelected([0, 1, 2])}
              >
                All 3 kids
              </Button>
            </div>
            <Button className="min-h-14 w-48 text-lg" onClick={() => start()}>
              Start
            </Button>
          </div>
        )}

        {done && state && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 p-4 text-center"
          >
            <p className="text-3xl font-bold text-white">
              {dropWinnerText(state, heroNames)}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                className="min-h-12 text-lg"
                onClick={() =>
                  start(
                    state.catchers.map((c) => c.slot),
                    state.mode,
                  )
                }
              >
                Again
              </Button>
              <Button
                variant="secondary"
                className="min-h-12 text-lg"
                onClick={() => change(() => null)}
              >
                Pick players
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
