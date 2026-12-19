import { useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks";
import { playSound } from "@/lib/game-sound";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { HubGameProps } from "./catalog";
import { usePlayfield } from "./engine/playfield";
import { drawSprite, drawTextSprite } from "./engine/sprite-cache";
import { useGameLoop } from "./engine/use-game-loop";
import { useLiveState } from "./engine/use-live-state";
import { HeroPicker, HeroPortrait, PlayersBar, usePlayerPick } from "./hero-ui";
import {
  drawHeroSprite,
  type HeroPose,
  type KidHero,
  useKidHeroes,
} from "./kid-heroes";
import {
  BRIDGE_FALL_MS,
  BRIDGE_GROUND_Y,
  BRIDGE_HERO_SCREEN_X,
  BRIDGE_JUICE_MS,
  BRIDGE_WORLD,
  type BridgeSegment,
  type BridgeState,
  holdPad,
  newBridgeState,
  plankUp,
  tickBridge,
} from "./logic/rainbow-bridge";
import { useReportScore } from "./use-report-score";

const HERO_SIZE = 16;
const BADGE = 7;
const PAD_KEYS = ["1", "2", "3"];

/** The next gap ahead of the hero (the one being crossed counts). */
function nextGap(s: BridgeState): BridgeSegment | null {
  return s.segments.find((g) => g.kind === "gap" && g.x1 > s.heroX) ?? null;
}

/** Sky, sun, far hills and the river below the path; painted once. */
export function paintBridgeStill(ctx: CanvasRenderingContext2D) {
  const { w, h } = BRIDGE_WORLD;
  const sky = ctx.createLinearGradient(0, 0, 0, BRIDGE_GROUND_Y);
  sky.addColorStop(0, "#38bdf8");
  sky.addColorStop(1, "#e0f2fe");
  ctx.fillStyle = sky;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(130, 16, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#a7f3d0";
  ctx.beginPath();
  ctx.moveTo(-w, BRIDGE_GROUND_Y);
  ctx.quadraticCurveTo(w * 0.2, BRIDGE_GROUND_Y - 22, w * 0.5, BRIDGE_GROUND_Y);
  ctx.quadraticCurveTo(w * 0.8, BRIDGE_GROUND_Y - 18, 2 * w, BRIDGE_GROUND_Y);
  ctx.lineTo(2 * w, 2 * h);
  ctx.lineTo(-w, 2 * h);
  ctx.closePath();
  ctx.fill();
  // The river the hero must not fall into.
  ctx.fillStyle = "#2563eb";
  ctx.fillRect(-w, BRIDGE_GROUND_Y + 6, 3 * w, 2 * h);
  ctx.fillStyle = "#60a5fa";
  for (let x = -w; x < 2 * w; x += 12) {
    ctx.fillRect(x, BRIDGE_GROUND_Y + 10, 5, 0.8);
    ctx.fillRect(x + 6, BRIDGE_GROUND_Y + 16, 5, 0.8);
  }
}

/** A gap owner's badge (their colour and initial) with its top-left at (0, 0). */
function paintBadge(g: CanvasRenderingContext2D, hero: KidHero) {
  const r = BADGE / 2;
  g.fillStyle = hero.colorHex;
  g.strokeStyle = "#ffffff";
  g.lineWidth = 0.6;
  g.beginPath();
  g.arc(r, r, r * 0.92, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = `bold ${r * 1.1}px sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(hero.name.charAt(0).toUpperCase(), r, r + 0.2);
}

/** One frame: the path scrolling past, planks (up or ghostly), owners' badges, hero, pops. */
export function paintBridgeMoving(
  ctx: CanvasRenderingContext2D,
  s: BridgeState,
  heroes: readonly KidHero[],
  reduceMotion: boolean,
) {
  const camera = s.heroX - BRIDGE_HERO_SCREEN_X;
  const { w } = BRIDGE_WORLD;
  for (const g of s.segments) {
    const x = g.x0 - camera;
    const width = g.x1 - g.x0;
    if (x > 2 * w || x + width < -w) continue;
    if (g.kind === "ground") {
      ctx.fillStyle = "#a16207";
      ctx.fillRect(x, BRIDGE_GROUND_Y, width, 40);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(x, BRIDGE_GROUND_Y, width, 2.5);
      continue;
    }
    const owner = heroes[s.players[g.owner]];
    const up = plankUp(s, g);
    if (!up) ctx.globalAlpha = 0.28;
    ctx.fillStyle = owner.colorHex;
    ctx.fillRect(x, BRIDGE_GROUND_Y, width, 2.4);
    ctx.fillStyle = "#fde047";
    ctx.fillRect(x, BRIDGE_GROUND_Y + 2.4, width, 0.9);
    ctx.fillStyle = "#f472b6";
    ctx.fillRect(x, BRIDGE_GROUND_Y + 3.3, width, 0.9);
    ctx.globalAlpha = 1;
    drawSprite(
      ctx,
      `bridge-badge|${owner.slot}|${owner.colorHex}|${owner.name.charAt(0)}`,
      x + width / 2 - BADGE / 2,
      BRIDGE_GROUND_Y - 16,
      BADGE,
      BADGE,
      (b) => paintBadge(b, owner),
    );
  }

  const gap = nextGap(s);
  const n = s.players.length;
  const walkerIndex = gap && n > 1 ? (gap.owner + 1) % n : 0;
  const walker = heroes[s.players[walkerIndex]];
  const falling = s.fallMs > 0;
  const pose: HeroPose = falling ? "oops" : s.readyMs > 0 ? "jump" : "run";
  const drop = falling ? (s.fallMs / BRIDGE_FALL_MS) * 30 : 0;
  const bob =
    !reduceMotion && !falling && s.readyMs === 0
      ? Math.abs(Math.sin(s.elapsedMs / 120)) * -0.8
      : 0;
  const wobble = !reduceMotion && falling ? Math.sin(s.fallMs / 50) * 0.3 : 0;
  drawHeroSprite(
    ctx,
    walker,
    pose,
    BRIDGE_HERO_SCREEN_X,
    BRIDGE_GROUND_Y + drop + bob,
    HERO_SIZE,
    wobble,
  );

  for (const p of s.pops) {
    drawTextSprite(ctx, p.text, p.x, p.y, { size: 4.4, color: "#fef08a" });
  }
}

export function bridgeViewKey(s: BridgeState | null): string {
  if (!s) return "none";
  return [
    s.score,
    s.hearts,
    s.over,
    s.held.join(","),
    s.juice.map((j) => Math.ceil(j / 300)).join(","),
    nextGap(s)?.owner ?? -1,
  ].join("|");
}

/**
 * Rainbow Bridge: the kids hold their colour pads to keep each other's rainbow planks
 * up while a hero walks across the gaps; pads run dry if held too long.
 */
export function RainbowBridgeGame({
  onScore,
  playerMemberId,
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const { heroes, startSlot } = useKidHeroes(playerMemberId);
  const { players, toggle, pickAll } = usePlayerPick(startSlot);
  const [state, change] = useLiveState<BridgeState | null>(
    () => null,
    bridgeViewKey,
  );
  const { canvasRef, drawLayers } = usePlayfield(BRIDGE_WORLD);
  const reduceMotion = usePrefersReducedMotion();

  const over = state?.over ?? false;
  const running = state !== null && !over;
  const score = state?.score ?? 0;
  useReportScore(onScore, score, state === null || over);

  const paint = useCallback(
    (s: BridgeState) =>
      drawLayers(
        "bridge",
        (ctx) => paintBridgeStill(ctx),
        (ctx) => paintBridgeMoving(ctx, s, heroes, reduceMotion),
      ),
    [drawLayers, heroes, reduceMotion],
  );

  useGameLoop((dt) => {
    const next = change((s) => (s ? tickBridge(s, dt, rng) : s));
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

  const press = useCallback(
    (index: number, down: boolean) =>
      change((s) => (s ? holdPad(s, index, down) : s)),
    [change],
  );

  useEffect(() => {
    if (!running) return;
    const onKey = (down: boolean) => (event: KeyboardEvent) => {
      const index = PAD_KEYS.indexOf(event.key);
      if (index < 0) return;
      event.preventDefault();
      press(index, down);
    };
    const keyDown = onKey(true);
    const keyUp = onKey(false);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
    };
  }, [running, press]);

  const start = () => change(() => newBridgeState({ players }));
  const slots = state?.players ?? players;
  const holderIndex = state ? (nextGap(state)?.owner ?? null) : null;
  const holderSlot = holderIndex === null ? null : slots[holderIndex];
  const hearts = state?.hearts ?? 3;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-lg font-semibold text-foreground lg:text-2xl">
        <span>Score: {score}</span>
        <PlayersBar heroes={heroes} slots={slots} activeSlot={holderSlot} />
        <span role="img" aria-label={`${hearts} hearts`}>
          {"❤️".repeat(Math.max(0, hearts))}
          {"🖤".repeat(Math.max(0, 3 - hearts))}
        </span>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-sky-300">
        <canvas
          ref={canvasRef}
          aria-label="Rainbow Bridge play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
        />

        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/55 p-4 text-center">
            <p className="text-lg font-semibold text-white">
              Who's building the bridge? Tap each kid playing.
            </p>
            <HeroPicker
              heroes={heroes}
              players={players}
              onToggle={toggle}
              onPickAll={pickAll}
            />
            <p className="max-w-lg text-base font-medium text-white sm:text-lg">
              Each gap has a kid's colour. Hold your pad to keep your rainbow
              plank up while the hero crosses, then let go so it refills. Watch
              whose turn is next!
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
              Out of hearts! Team score {state.score}
            </p>
            <p className="text-lg text-white/85">
              {state.crossed} {state.crossed === 1 ? "gap" : "gaps"} crossed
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

      {state !== null && (
        <div className="flex shrink-0 gap-2 sm:gap-3">
          {state.players.map((slot, i) => {
            const hero = heroes[slot];
            const held = state.held[i];
            const isNext = holderIndex === i && !over;
            const full = Math.max(
              0,
              Math.min(100, (state.juice[i] / BRIDGE_JUICE_MS) * 100),
            );
            return (
              <button
                key={slot}
                type="button"
                aria-pressed={held}
                aria-label={`Hold ${hero.name}'s rainbow`}
                disabled={over}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  press(i, true);
                }}
                onPointerUp={() => press(i, false)}
                onPointerCancel={() => press(i, false)}
                onContextMenu={(e) => e.preventDefault()}
                className={cn(
                  "flex min-h-20 flex-1 touch-none select-none items-center gap-3 rounded-2xl border-4 px-3 text-left text-white transition-transform",
                  held
                    ? "scale-[0.98] border-white"
                    : isNext
                      ? "border-amber-300 ring-4 ring-amber-300/70"
                      : "border-transparent opacity-70",
                )}
                style={{ backgroundColor: hero.colorHex }}
              >
                <HeroPortrait hero={hero} />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-lg font-bold lg:text-2xl">
                    {held
                      ? `${hero.name}: holding!`
                      : isNext
                        ? `👉 Hold, ${hero.name}!`
                        : hero.name}
                  </span>
                  <span className="h-3 w-full overflow-hidden rounded-full bg-black/30">
                    <span
                      className="block h-full rounded-full bg-white transition-[width] duration-300 ease-linear"
                      style={{ width: `${full}%` }}
                    />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
