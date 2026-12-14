import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks";
import { playSound } from "@/lib/game-sound";
import { haptics } from "@/lib/haptics";
import type { HubGameProps } from "./catalog";
import { usePlayfield } from "./engine/playfield";
import { drawSprite, drawTextSprite } from "./engine/sprite-cache";
import { useGameLoop } from "./engine/use-game-loop";
import { useLiveState } from "./engine/use-live-state";
import { HeroPicker, PlayersBar, usePlayerPick } from "./hero-ui";
import { drawHeroSprite, type KidHero, useKidHeroes } from "./kid-heroes";
import {
  newPancakeState,
  PANCAKE_JARS,
  PANCAKE_PLATE,
  PANCAKE_ROUND_MS,
  PANCAKE_SPOTS,
  PANCAKE_TRASH,
  PANCAKE_WORLD,
  type PancakeStage,
  type PancakeState,
  type Topping,
  tapKitchen,
  ticketRect,
  tickPancakes,
} from "./logic/pancake-rush";
import type { HeroSlot } from "./logic/tag-team-dash";
import { useReportScore } from "./use-report-score";

const CAKE_W = 12;
const CAKE_H = 6;
const TOPPING_W = 10;
const TOPPING_H = 4;
const COOK_SIZE = 13;
/** Where each station's cook stands (griddle, toppings, orders). */
const STATION_X = [28, 81, 134] as const;

function secondsLeftOf(s: PancakeState | null): number {
  return s
    ? Math.max(0, Math.ceil((PANCAKE_ROUND_MS - s.elapsedMs) / 1000))
    : PANCAKE_ROUND_MS / 1000;
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const CAKE_FILL: Record<PancakeStage, string> = {
  batter: "#fef3c7",
  "flip-me": "#fde68a",
  flipped: "#f59e0b",
  done: "#d97706",
  burnt: "#292524",
};

/** A pancake seen from the side, its box's top-left at (0, 0). */
function paintCake(g: CanvasRenderingContext2D, stage: PancakeStage) {
  g.fillStyle = CAKE_FILL[stage];
  g.strokeStyle = stage === "burnt" ? "#0c0a09" : "#92400e";
  g.lineWidth = 0.45;
  g.beginPath();
  g.ellipse(
    CAKE_W / 2,
    CAKE_H / 2,
    CAKE_W / 2 - 0.3,
    CAKE_H / 2 - 0.4,
    0,
    0,
    Math.PI * 2,
  );
  g.fill();
  g.stroke();
  if (stage === "flip-me") {
    // Bubbles: it's ready to flip.
    g.fillStyle = "#fffbeb";
    for (const [bx, by] of [
      [3.5, 2.6],
      [6.2, 3.4],
      [8.6, 2.4],
    ]) {
      g.beginPath();
      g.arc(bx, by, 0.6, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (stage === "done") {
    g.fillStyle = "#fcd34d";
    g.beginPath();
    g.ellipse(CAKE_W / 2 - 1.5, CAKE_H / 2 - 0.8, 2.2, 0.7, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** A topping on top of a stack (or on a jar's label), its box's top-left at (0, 0). */
function paintTopping(g: CanvasRenderingContext2D, kind: Topping) {
  if (kind === "berries") {
    const dots: [number, number, string][] = [
      [2.2, 2.2, "#1d4ed8"],
      [4.6, 1.6, "#dc2626"],
      [6.8, 2.4, "#1d4ed8"],
      [8.4, 1.8, "#dc2626"],
    ];
    for (const [x, y, c] of dots) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, 1.1, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === "sprinkles") {
    const colors = ["#ef4444", "#22c55e", "#3b82f6", "#eab308", "#ec4899"];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = colors[i % colors.length];
      g.fillRect(1 + i * 1.05, 1 + (i % 3) * 0.8, 0.7, 1.4);
    }
  } else {
    for (const x of [2.4, 5, 7.6]) {
      g.fillStyle = "#fde047";
      g.strokeStyle = "#ca8a04";
      g.lineWidth = 0.3;
      g.beginPath();
      g.arc(x, 2, 1.2, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }
}

/** An order ticket: N little pancakes and the topping wanted, top-left at (0, 0). */
function paintTicket(
  g: CanvasRenderingContext2D,
  count: number,
  topping: Topping,
  w: number,
  h: number,
) {
  g.fillStyle = "#ffffff";
  g.strokeStyle = "#94a3b8";
  g.lineWidth = 0.5;
  g.beginPath();
  g.roundRect(0, 0, w, h, 1.5);
  g.fill();
  g.stroke();
  g.fillStyle = "#e2e8f0";
  g.fillRect(0, 0, w, 2);
  for (let i = 0; i < count; i++) {
    g.save();
    g.translate(2 + i * 8.5, 5);
    g.scale(0.7, 0.7);
    paintCake(g, "done");
    g.restore();
  }
  g.save();
  g.translate(2 + count * 8.5 + 1, 5.5);
  g.scale(0.9, 0.9);
  paintTopping(g, topping);
  g.restore();
}

/** Kitchen wall, counter, griddle, jars, plate and trash: none of them move. */
export function paintPancakeStill(ctx: CanvasRenderingContext2D) {
  const { w, h } = PANCAKE_WORLD;
  ctx.fillStyle = "#fef9c3";
  ctx.fillRect(-w, -h, 3 * w, 3 * h);
  ctx.fillStyle = "#fde68a";
  for (let x = -w; x < 2 * w; x += 8) ctx.fillRect(x, -h, 0.3, 3 * h);
  for (let y = -h; y < 74; y += 8) ctx.fillRect(-w, y, 3 * w, 0.3);
  // Counter.
  ctx.fillStyle = "#b45309";
  ctx.fillRect(-w, 74, 3 * w, h);
  ctx.fillStyle = "#92400e";
  ctx.fillRect(-w, 74, 3 * w, 1.2);

  // Station signs.
  ctx.font = "bold 4px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#78350f";
  ctx.fillText("GRIDDLE", 28, 36);
  ctx.fillText("TOPPINGS", 81, 14);
  ctx.fillText("ORDERS", 134, 3);

  // Griddle.
  ctx.fillStyle = "#44403c";
  ctx.beginPath();
  ctx.roundRect(2, 40, 52, 20, 2);
  ctx.fill();
  ctx.fillStyle = "#57534e";
  for (const s of PANCAKE_SPOTS) {
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 7, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Topping jars.
  for (const jar of PANCAKE_JARS) {
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.roundRect(jar.x - 6, jar.y - 7, 12, 14, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(jar.x - 6.5, jar.y - 8.5, 13, 2);
    ctx.save();
    ctx.translate(jar.x - TOPPING_W / 2, jar.y - 1);
    paintTopping(ctx, jar.kind);
    ctx.restore();
  }

  // Plate and trash.
  ctx.fillStyle = "#f8fafc";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.ellipse(PANCAKE_PLATE.x, PANCAKE_PLATE.y + 2.5, 10, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#64748b";
  ctx.beginPath();
  ctx.roundRect(PANCAKE_TRASH.x - 3.5, PANCAKE_TRASH.y - 4, 7, 8, 1);
  ctx.fill();
  ctx.fillStyle = "#475569";
  ctx.fillRect(PANCAKE_TRASH.x - 4.2, PANCAKE_TRASH.y - 5, 8.4, 1.4);
}

/** Who cooks where: one kid per station, or fewer kids covering more of the kitchen. */
function cooks(
  players: readonly HeroSlot[],
): { slot: HeroSlot; x: number; station: 0 | 1 | 2 }[] {
  if (players.length >= 3) {
    return players.slice(0, 3).map((slot, i) => ({
      slot,
      x: STATION_X[i],
      station: i as 0 | 1 | 2,
    }));
  }
  if (players.length === 2) {
    return [
      { slot: players[0], x: STATION_X[0], station: 0 },
      { slot: players[1], x: (STATION_X[1] + STATION_X[2]) / 2, station: 2 },
    ];
  }
  return [{ slot: players[0], x: STATION_X[1], station: 1 }];
}

/** One frame's moving parts: pancakes, the plate's stack, tickets, the cooks and pops. */
export function paintPancakeMoving(
  ctx: CanvasRenderingContext2D,
  s: PancakeState,
  heroes: readonly KidHero[],
  reduceMotion: boolean,
) {
  s.griddle.forEach((cake, i) => {
    if (!cake) return;
    const spot = PANCAKE_SPOTS[i];
    const jiggle =
      !reduceMotion && cake.stage === "flip-me"
        ? Math.sin(cake.ms / 90) * 0.5
        : 0;
    drawSprite(
      ctx,
      `pancake|${cake.stage}`,
      spot.x - CAKE_W / 2,
      spot.y - CAKE_H / 2 + jiggle,
      CAKE_W,
      CAKE_H,
      (g) => paintCake(g, cake.stage),
    );
  });

  for (let k = 0; k < s.plate.count; k++) {
    drawSprite(
      ctx,
      "pancake|done",
      PANCAKE_PLATE.x - CAKE_W / 2,
      PANCAKE_PLATE.y - CAKE_H / 2 - k * 2.4,
      CAKE_W,
      CAKE_H,
      (g) => paintCake(g, "done"),
    );
  }
  if (s.plate.topping && s.plate.count > 0) {
    const kind = s.plate.topping;
    drawSprite(
      ctx,
      `topping|${kind}`,
      PANCAKE_PLATE.x - TOPPING_W / 2,
      PANCAKE_PLATE.y - 4 - (s.plate.count - 1) * 2.4,
      TOPPING_W,
      TOPPING_H,
      (g) => paintTopping(g, kind),
    );
  }

  s.orders.forEach((o, i) => {
    const r = ticketRect(i);
    drawSprite(ctx, `ticket|${o.count}|${o.topping}`, r.x, r.y, r.w, r.h, (g) =>
      paintTicket(g, o.count, o.topping, r.w, r.h),
    );
    const left = Math.max(0, o.patienceMs / o.maxPatienceMs);
    ctx.fillStyle =
      left > 0.5 ? "#22c55e" : left > 0.25 ? "#eab308" : "#ef4444";
    ctx.fillRect(r.x + 2, r.y + r.h - 3, (r.w - 4) * left, 1.6);
  });

  for (const cook of cooks(s.players)) {
    const cheering = s.cheerMs[cook.station] > 0;
    drawHeroSprite(
      ctx,
      heroes[cook.slot],
      cheering ? "jump" : "run",
      cook.x,
      89 + (cheering && !reduceMotion ? -1.5 : 0),
      COOK_SIZE,
    );
  }

  for (const p of s.pops) {
    drawTextSprite(ctx, p.text, p.x, p.y, { size: 4.2, color: "#fef08a" });
  }
}

export function pancakeViewKey(s: PancakeState | null): string {
  if (!s) return "none";
  return [s.score, s.served, secondsLeftOf(s), s.over].join("|");
}

/**
 * Pancake Rush: the kids run a pancake kitchen together for 2 minutes: pour, flip, top
 * and serve the orders before the customers run out of patience.
 */
export function PancakeRushGame({
  onScore,
  playerMemberId,
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const { heroes, startSlot } = useKidHeroes(playerMemberId);
  const { players, toggle, pickAll } = usePlayerPick(startSlot);
  const [state, change] = useLiveState<PancakeState | null>(
    () => null,
    pancakeViewKey,
  );
  const { canvasRef, drawLayers, pointFrom } = usePlayfield(PANCAKE_WORLD);
  const reduceMotion = usePrefersReducedMotion();

  const over = state?.over ?? false;
  const running = state !== null && !over;
  const score = state?.score ?? 0;
  useReportScore(onScore, score, state === null || over);

  const paint = useCallback(
    (s: PancakeState) =>
      drawLayers(
        "kitchen",
        (ctx) => paintPancakeStill(ctx),
        (ctx) => paintPancakeMoving(ctx, s, heroes, reduceMotion),
      ),
    [drawLayers, heroes, reduceMotion],
  );

  useGameLoop((dt) => {
    const next = change((s) => (s ? tickPancakes(s, dt, rng) : s));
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

  const tap = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!running) return;
    const { x, y } = pointFrom(e);
    const next = change((s) => (s ? tapKitchen(s, x, y) : s));
    if (next && next.events.length > 0) {
      for (const sound of next.events) playSound(sound);
      haptics.tap();
    }
  };

  const start = () => change(() => newPancakeState({ players }));
  const slots = state?.players ?? players;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-lg font-semibold text-foreground lg:text-2xl">
        <span>
          Score: {score}
          <span className="ml-3 text-base text-muted-foreground lg:text-lg">
            {state?.served ?? 0} served
          </span>
        </span>
        <PlayersBar heroes={heroes} slots={slots} />
        <span>{clock(secondsLeftOf(state))} left</span>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-amber-100">
        <canvas
          ref={canvasRef}
          aria-label="Pancake Rush play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={tap}
        />

        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/55 p-4 text-center">
            <p className="text-lg font-semibold text-white">
              Who's cooking? Tap each kid playing.
            </p>
            <HeroPicker
              heroes={heroes}
              players={players}
              onToggle={toggle}
              onPickAll={pickAll}
            />
            <p className="max-w-xl text-base font-medium text-white sm:text-lg">
              Tap the griddle to pour, tap again when it bubbles to flip, and
              when it's golden to plate it. Add the topping, then tap the order
              ticket it matches. Split the kitchen: griddle, toppings, orders!
            </p>
            <Button className="min-h-14 w-48 text-lg" onClick={start}>
              Start
            </Button>
          </div>
        )}

        {over && state && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 p-4 text-center"
          >
            <p className="text-3xl font-bold text-white">
              Kitchen closed! Team score {state.score}
            </p>
            <p className="text-lg text-white/85">
              {state.served} {state.served === 1 ? "order" : "orders"} served
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button className="min-h-12 text-lg" onClick={start}>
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
