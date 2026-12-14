import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks";
import { playSound } from "@/lib/game-sound";
import { haptics } from "@/lib/haptics";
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
import {
  DASH_GROUND_Y,
  DASH_RUNNER_X,
  DASH_WORLD,
  type DashState,
  dashFinalScore,
  type HeroSlot,
  jumpDash,
  newDashState,
  tagDash,
  tickDash,
} from "./logic/tag-team-dash";
import { useReportScore } from "./use-report-score";

const HERO_SIZE = 18;

/** Stage themes for the cached StillLayer (repainted at most once every 20s). */
const STAGES: ReadonlyArray<{
  skyTop: string;
  skyBottom: string;
  hill: string;
  ground: string;
  stripe: string;
  label: string;
}> = [
  {
    skyTop: "#38bdf8",
    skyBottom: "#bae6fd",
    hill: "#4ade80",
    ground: "#16a34a",
    stripe: "#15803d",
    label: "Sunny Ballpark",
  },
  {
    skyTop: "#f472b6",
    skyBottom: "#fde68a",
    hill: "#c084fc",
    ground: "#ec4899",
    stripe: "#db2777",
    label: "Rainbow Bike Path",
  },
  {
    skyTop: "#fb923c",
    skyBottom: "#fef08a",
    hill: "#d97706",
    ground: "#b45309",
    stripe: "#92400e",
    label: "Dino Canyon",
  },
];

/** Still backdrop painted once per stage into StillLayer (opaque past letterbox bars). */
export function paintDashStill(
  ctx: CanvasRenderingContext2D,
  stage: 0 | 1 | 2,
) {
  const { w, h } = DASH_WORLD;
  const theme = STAGES[stage];
  const sky = ctx.createLinearGradient(0, 0, 0, DASH_GROUND_Y);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);

  // Rolling background hills
  ctx.fillStyle = theme.hill;
  ctx.beginPath();
  ctx.moveTo(-w, DASH_GROUND_Y);
  ctx.quadraticCurveTo(w * 0.22, DASH_GROUND_Y - 22, w * 0.48, DASH_GROUND_Y);
  ctx.quadraticCurveTo(w * 0.78, DASH_GROUND_Y - 26, w * 1.15, DASH_GROUND_Y);
  ctx.lineTo(2 * w, DASH_GROUND_Y);
  ctx.lineTo(2 * w, 2 * h);
  ctx.lineTo(-w, 2 * h);
  ctx.closePath();
  ctx.fill();

  // Solid running track
  ctx.fillStyle = theme.ground;
  ctx.fillRect(-w, DASH_GROUND_Y, 3 * w, h * 2);
  ctx.fillStyle = theme.stripe;
  ctx.fillRect(-w, DASH_GROUND_Y, 3 * w, 2.2);
}

/** Pixels per world unit in cached sprites: sharp on the wall's 2560-wide panel. */
const SPRITE_PX_PER_UNIT = 16;
/** Room around a sprite for its outline, in world units. */
const SPRITE_PAD = 1;
const RING_RADIUS = HERO_SIZE * 0.7;
const spriteCache = new Map<string, HTMLCanvasElement | null>();

/**
 * Draws `paint` once into a small canvas of `w` x `h` world units (plus SPRITE_PAD on
 * each side, with `paint` drawing from (0, 0)) and returns it from then on.
 *
 * Why: on the wall's Pi, curved outlines drawn fresh every frame were the cost. The
 * obstacles' rounded edges held Tag-Team Dash in the 30s and the swap ring took it to
 * about 18 fps; as cached images it holds 60 (measured on hubpi 2026-12-13). Null where
 * no canvas can be made (the caller then draws directly).
 */
function cachedSprite(
  key: string,
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D) => void,
): HTMLCanvasElement | null {
  if (spriteCache.has(key)) return spriteCache.get(key) ?? null;
  let canvas: HTMLCanvasElement | null = null;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = Math.ceil((w + 2 * SPRITE_PAD) * SPRITE_PX_PER_UNIT);
    c.height = Math.ceil((h + 2 * SPRITE_PAD) * SPRITE_PX_PER_UNIT);
    const g = c.getContext("2d");
    if (g) {
      g.scale(SPRITE_PX_PER_UNIT, SPRITE_PX_PER_UNIT);
      g.translate(SPRITE_PAD, SPRITE_PAD);
      paint(g);
      canvas = c;
    }
  }
  spriteCache.set(key, canvas);
  return canvas;
}

/** One obstacle with its top-left corner at (0, 0). */
function paintObstacle(
  ctx: CanvasRenderingContext2D,
  kind: 0 | 1 | 2,
  w: number,
  h: number,
) {
  ctx.fillStyle = kind === 0 ? "#ef4444" : kind === 1 ? "#f97316" : "#64748b";
  ctx.strokeStyle = "#1f2937";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 1.4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.fillRect(1, 1.5, w - 2, 1.4);
}

/** The gold invincibility ring, in a square of side 2 * RING_RADIUS from (0, 0). */
function paintRing(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = "rgba(253,224,71,0.9)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(RING_RADIUS, RING_RADIUS, RING_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
}

/** Paints one frame's moving things (track dashes, obstacles, items, hero, pops) over the still backdrop. */
export function paintDashMoving(
  ctx: CanvasRenderingContext2D,
  s: DashState,
  heroes: [KidHero, KidHero, KidHero],
  reduceMotion: boolean,
) {
  // Subtle scrolling ground dashes for speed feel (single batched path)
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  const offset = s.distance % 18;
  for (let gx = -offset; gx < DASH_WORLD.w + 18; gx += 18) {
    ctx.fillRect(gx, DASH_GROUND_Y + 5, 7, 1.4);
  }

  // Obstacles: copies of one cached image per kind (see cachedSprite).
  for (const o of s.obstacles) {
    const top = DASH_GROUND_Y - o.h;
    const sprite = cachedSprite(
      `obstacle-${o.kind}-${o.w}x${o.h}`,
      o.w,
      o.h,
      (g) => paintObstacle(g, o.kind, o.w, o.h),
    );
    if (sprite) {
      ctx.drawImage(
        sprite,
        o.x - SPRITE_PAD,
        top - SPRITE_PAD,
        o.w + 2 * SPRITE_PAD,
        o.h + 2 * SPRITE_PAD,
      );
    } else {
      ctx.save();
      ctx.translate(o.x, top);
      paintObstacle(ctx, o.kind, o.w, o.h);
      ctx.restore();
    }
  }

  // Collectibles
  for (const it of s.items) {
    drawGameIcon(
      ctx,
      it.kind,
      it.slot,
      it.x,
      it.y,
      it.kind === "star" ? 7.5 : 9.5,
    );
  }

  // Active hero burst aura
  const hero = heroes[s.activeSlot];
  if (s.burstKind || s.shieldArmed) {
    const auraColor =
      s.burstKind === "blitz"
        ? "rgba(250,204,21,0.42)"
        : s.burstKind === "magnet"
          ? "rgba(244,114,182,0.38)"
          : "rgba(45,212,191,0.38)";
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(
      DASH_RUNNER_X,
      s.y - HERO_SIZE * 0.48,
      HERO_SIZE * 0.64,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Active hero sprite
  const pose: HeroPose =
    s.hurtMs > 0 ? "oops" : s.y < DASH_GROUND_Y - 1 ? "jump" : "run";
  const bob =
    !reduceMotion && pose === "run" ? Math.sin(s.elapsedMs / 55) * 0.7 : 0;
  const wobble =
    !reduceMotion && pose === "oops" ? Math.sin(s.elapsedMs / 45) * 0.16 : 0;
  // After a swap the hero is invincible: a gold ring, plus a flicker unless motion is reduced.
  if (s.invincibleMs > 0) {
    const d = 2 * RING_RADIUS;
    const ring = cachedSprite("swap-ring", d, d, paintRing);
    const left = DASH_RUNNER_X - RING_RADIUS;
    const top = s.y - HERO_SIZE * 0.48 - RING_RADIUS;
    if (ring) {
      ctx.drawImage(
        ring,
        left - SPRITE_PAD,
        top - SPRITE_PAD,
        d + 2 * SPRITE_PAD,
        d + 2 * SPRITE_PAD,
      );
    } else {
      ctx.save();
      ctx.translate(left, top);
      paintRing(ctx);
      ctx.restore();
    }
  }
  const flicker =
    !reduceMotion &&
    s.invincibleMs > 0 &&
    Math.floor(s.elapsedMs / 110) % 2 === 1;
  if (flicker) ctx.globalAlpha = 0.45;
  drawHeroSprite(ctx, hero, pose, DASH_RUNNER_X, s.y + bob, HERO_SIZE, wobble);
  if (flicker) ctx.globalAlpha = 1;

  // Floating score/power pops
  if (s.pops.length > 0) {
    ctx.font = "bold 4.4px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of s.pops) {
      ctx.fillStyle = "#111827";
      ctx.fillText(p.text, p.x + 0.3, p.y + 0.3);
      ctx.fillStyle = "#fef08a";
      ctx.fillText(p.text, p.x, p.y);
    }
  }
}

/** Re-renders React HUD only when visible counters or tag availability change. */
export function dashViewKey(s: DashState | null): string {
  if (!s) return "none";
  return [
    dashFinalScore(s),
    s.hearts,
    s.activeSlot,
    s.stage,
    s.tagCooldownMs <= 0,
    s.burstKind ?? "",
    s.easy,
    s.over,
  ].join("|");
}

/**
 * Tag-Team Dash: tap to jump (and double-jump!) with all three kid heroes sharing
 * three hearts. Tap TAG! or grab a High-Five badge to swap siblings and fire their
 * burst power. Easy mode runs slower and scores half for younger players.
 */
export function TagTeamDashGame({
  onScore,
  playerMemberId,
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const { heroes, startSlot } = useKidHeroes(playerMemberId);
  const [state, change] = useLiveState<DashState | null>(
    () => null,
    dashViewKey,
  );
  const { canvasRef, drawLayers } = usePlayfield(DASH_WORLD);
  const reduceMotion = usePrefersReducedMotion();

  const over = state?.over ?? false;
  const running = state !== null && !over;
  const shownScore = state ? dashFinalScore(state) : 0;
  useReportScore(onScore, shownScore, state === null || over);

  const play = useCallback((next: DashState | null) => {
    if (!next || next.events.length === 0) return;
    for (const sound of next.events) playSound(sound);
    haptics.tap();
  }, []);

  const paint = useCallback(
    (s: DashState) =>
      drawLayers(
        `dash-stage-${s.stage}`,
        (ctx) => paintDashStill(ctx, s.stage),
        (ctx) => paintDashMoving(ctx, s, heroes, reduceMotion),
      ),
    [drawLayers, heroes, reduceMotion],
  );

  useGameLoop((dt) => {
    const next = change((s) => (s ? tickDash(s, dt, rng) : s));
    play(next);
    if (next) paint(next);
  }, running);

  useEffect(() => {
    if (state) paint(state);
  }, [state, paint]);

  const doJump = useCallback(() => {
    if (!running) return;
    play(change((s) => (s ? jumpDash(s) : s)));
  }, [running, change, play]);

  const doTag = useCallback(() => {
    if (!running) return;
    play(change((s) => (s ? tagDash(s) : s)));
  }, [running, change, play]);

  useEffect(() => {
    if (!running) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === " " || event.key === "ArrowUp") {
        event.preventDefault();
        doJump();
      } else if (
        event.key === "t" ||
        event.key === "T" ||
        event.key === "Shift"
      ) {
        event.preventDefault();
        doTag();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, doJump, doTag]);

  const start = (easy: boolean) => {
    change(() => newDashState({ startSlot, easy }));
  };

  const activeHero = heroes[state?.activeSlot ?? startSlot];
  const nextSlot = (((state?.activeSlot ?? startSlot) + 1) % 3) as HeroSlot;
  const nextHero = heroes[nextSlot];
  const tagReady = running && (state?.tagCooldownMs ?? 1) <= 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-lg font-semibold text-foreground lg:text-2xl">
        <span>
          Score: {shownScore}
          {state?.easy ? " (Easy)" : ""}
        </span>
        <span className="flex items-center gap-2">
          <span>{activeHero.name}</span>
          <span role="img" aria-label={`${state?.hearts ?? 3} hearts`}>
            {"❤️".repeat(state?.hearts ?? 3)}
            {"🖤".repeat(Math.max(0, 3 - (state?.hearts ?? 3)))}
          </span>
        </span>
        <span className="text-sm text-muted-foreground lg:text-lg">
          {STAGES[state?.stage ?? 0].label}
        </span>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-sky-900">
        <canvas
          ref={canvasRef}
          aria-label="Tag-Team Dash play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={(e: ReactPointerEvent<HTMLCanvasElement>) => {
            e.preventDefault();
            doJump();
          }}
        />

        {running && (
          <Button
            type="button"
            disabled={!tagReady}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={doTag}
            className="absolute right-4 bottom-4 min-h-14 min-w-36 rounded-2xl text-lg font-bold shadow-lg"
          >
            {tagReady ? `TAG ${nextHero.name}! ⚡` : "Recharging…"}
          </Button>
        )}

        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/50 p-4 text-center">
            <div className="flex items-center justify-center gap-4">
              {heroes.map((h) => (
                <div key={h.slot} className="flex flex-col items-center gap-1">
                  <div
                    className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-white shadow"
                    style={{ backgroundColor: h.colorHex }}
                  >
                    {h.portraitSrc ? (
                      <img
                        src={h.portraitSrc}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl font-bold text-white">
                        {h.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-bold text-white">{h.name}</span>
                  <span className="text-xs text-amber-200">{h.powerLabel}</span>
                </div>
              ))}
            </div>
            <p className="max-w-lg text-base font-medium text-white sm:text-lg">
              Tap anywhere to jump and double-jump! Tap TAG to swap siblings and
              fire their special power.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                className="min-h-14 min-w-40 text-lg"
                onClick={() => start(false)}
              >
                Start
              </Button>
              <Button
                variant="secondary"
                className="min-h-14 min-w-40 text-lg"
                onClick={() => start(true)}
              >
                Start Easy
              </Button>
            </div>
          </div>
        )}

        {over && state && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 p-4 text-center"
          >
            <p className="text-3xl font-bold text-white">
              Great run! Score {shownScore}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                className="min-h-12 text-lg"
                onClick={() => start(state.easy)}
              >
                Again
              </Button>
              <Button
                variant="secondary"
                className="min-h-12 text-lg"
                onClick={() => start(!state.easy)}
              >
                {state.easy ? "Try Normal" : "Try Easy"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
