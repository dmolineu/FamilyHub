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
import {
  drawHeroSprite,
  type HeroPose,
  type KidHero,
  useKidHeroes,
} from "./kid-heroes";
import {
  KEEP_GEM_MS,
  KEEP_WALL_HP,
  KEEP_WALL_Y,
  KEEP_WORLD,
  type KeepPower,
  type KeepState,
  laneBounds,
  newKeepState,
  tapKeep,
  tickKeep,
} from "./logic/castle-keep";
import type { HeroSlot } from "./logic/tag-team-dash";
import { useReportScore } from "./use-report-score";

const HERO_SIZE = 15;
const INVADER_SIZE = 10;
const GEM_SIZE = 10;
/** How far the wall's top drops for each lost brick row. */
const ROW_DROP = 4;

/** What comes for each hero's lane, matching their theme. */
const INVADER_NAMES: Record<HeroSlot, string> = {
  0: "bouncy balls",
  1: "paint blobs",
  2: "baby dinos",
};

const POWER_LABEL: Record<KeepPower, string> = {
  blitz: "⚡ Blitz",
  shield: "🛡️ Shield",
  slow: "🐌 Slow",
};

/** The top of a lane's wall with `hp` brick rows left. */
function wallTop(hp: number): number {
  return KEEP_WALL_Y + (KEEP_WALL_HP - hp) * ROW_DROP;
}

/** Sky, hills, lane lines and the castle wall; painted again only when a wall loses a row. */
export function paintKeepStill(
  ctx: CanvasRenderingContext2D,
  s: KeepState,
  heroes: readonly KidHero[],
) {
  const { w, h } = KEEP_WORLD;
  const sky = ctx.createLinearGradient(0, 0, 0, KEEP_WALL_Y);
  sky.addColorStop(0, "#1e3a8a");
  sky.addColorStop(1, "#93c5fd");
  ctx.fillStyle = sky;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);

  ctx.fillStyle = "#4d7c0f";
  ctx.beginPath();
  ctx.moveTo(-w, KEEP_WALL_Y);
  ctx.quadraticCurveTo(w * 0.25, KEEP_WALL_Y - 16, w * 0.55, KEEP_WALL_Y);
  ctx.quadraticCurveTo(w * 0.8, KEEP_WALL_Y - 12, 2 * w, KEEP_WALL_Y);
  ctx.lineTo(2 * w, 2 * h);
  ctx.lineTo(-w, 2 * h);
  ctx.closePath();
  ctx.fill();

  // Lane lines, so each kid sees their own part of the wall.
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 0.5;
  ctx.setLineDash([2, 2]);
  for (let lane = 1; lane < s.lanes.length; lane++) {
    const { x0 } = laneBounds(s, lane);
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, KEEP_WALL_Y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (let lane = 0; lane < s.lanes.length; lane++) {
    const bounds = laneBounds(s, lane);
    // The outer lanes' wall runs on past the world's edges, so a wider screen than
    // 16:9 shows wall, not grass, at its sides.
    const x0 = lane === 0 ? -w : bounds.x0;
    const x1 = lane === s.lanes.length - 1 ? 2 * w : bounds.x1;
    const top = wallTop(s.wallHp[lane]);
    // Stone wall with brick rows.
    ctx.fillStyle = "#78716c";
    ctx.fillRect(x0, top, x1 - x0, 2 * h);
    ctx.fillStyle = "#57534e";
    for (let y = top + 3; y < h; y += 3) ctx.fillRect(x0, y, x1 - x0, 0.35);
    for (let y = top, row = 0; y < h; y += 3, row++) {
      for (let x = x0 + (row % 2 ? 3 : 0); x < x1; x += 6) {
        ctx.fillRect(x, y, 0.35, 3);
      }
    }
    // Battlements.
    ctx.fillStyle = "#a8a29e";
    for (let x = x0 + 1; x < x1 - 2; x += 6) ctx.fillRect(x, top - 2.5, 3, 2.5);
    // The guard's banner in their colour.
    const mid = (bounds.x0 + bounds.x1) / 2;
    ctx.fillStyle = "#44403c";
    ctx.fillRect(mid + 9, top - 14, 0.6, 14);
    ctx.fillStyle = heroes[s.lanes[lane]].colorHex;
    ctx.fillRect(mid + 9.6, top - 14, 6, 4);
  }
}

function paintInvader(
  g: CanvasRenderingContext2D,
  slot: HeroSlot,
  slowed: boolean,
) {
  const r = INVADER_SIZE / 2;
  g.translate(r, r);
  if (slot === 0) {
    // A bouncy ball with a grumpy face.
    g.fillStyle = "#f97316";
    g.beginPath();
    g.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#7c2d12";
    g.lineWidth = 0.5;
    g.beginPath();
    g.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    g.moveTo(-r * 0.9, 0);
    g.quadraticCurveTo(0, r * 0.5, r * 0.9, 0);
    g.stroke();
  } else if (slot === 1) {
    // A drippy paint blob.
    g.fillStyle = "#ec4899";
    g.beginPath();
    g.arc(0, -r * 0.1, r * 0.8, Math.PI, 0);
    g.lineTo(r * 0.8, r * 0.5);
    g.quadraticCurveTo(r * 0.6, r * 0.95, r * 0.4, r * 0.5);
    g.quadraticCurveTo(r * 0.15, r * 0.95, -r * 0.1, r * 0.5);
    g.quadraticCurveTo(-r * 0.4, r * 0.95, -r * 0.6, r * 0.5);
    g.lineTo(-r * 0.8, -r * 0.1);
    g.closePath();
    g.fill();
    g.fillStyle = "#fbcfe8";
    g.beginPath();
    g.arc(-r * 0.35, -r * 0.45, r * 0.15, 0, Math.PI * 2);
    g.fill();
  } else {
    // A baby dino with back spikes.
    g.fillStyle = "#16a34a";
    g.beginPath();
    g.ellipse(0, r * 0.2, r * 0.75, r * 0.6, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(r * 0.45, -r * 0.35, r * 0.42, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#facc15";
    for (const sx of [-0.55, -0.2, 0.15]) {
      g.beginPath();
      g.moveTo(sx * r, -r * 0.3);
      g.lineTo((sx + 0.17) * r, -r * 0.75);
      g.lineTo((sx + 0.34) * r, -r * 0.3);
      g.closePath();
      g.fill();
    }
  }
  // Eyes.
  const eyeY = slot === 2 ? -r * 0.4 : -r * 0.15;
  const eyeX = slot === 2 ? r * 0.45 : 0;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(eyeX - r * 0.25, eyeY, r * 0.2, 0, Math.PI * 2);
  g.arc(eyeX + r * 0.25, eyeY, r * 0.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#111827";
  g.beginPath();
  g.arc(eyeX - r * 0.22, eyeY + r * 0.05, r * 0.09, 0, Math.PI * 2);
  g.arc(eyeX + r * 0.28, eyeY + r * 0.05, r * 0.09, 0, Math.PI * 2);
  g.fill();
  if (slowed) {
    // Frosty when Slow is on.
    g.globalAlpha = 0.45;
    g.fillStyle = "#bfdbfe";
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }
}

const GEM_COLOR: Record<KeepPower, string> = {
  blitz: "#ef4444",
  shield: "#14b8a6",
  slow: "#a855f7",
};
const GEM_SYMBOL: Record<KeepPower, string> = {
  blitz: "⚡",
  shield: "🛡",
  slow: "🐌",
};

function paintGem(g: CanvasRenderingContext2D, kind: KeepPower) {
  const r = GEM_SIZE / 2;
  g.translate(r, r);
  g.fillStyle = GEM_COLOR[kind];
  g.strokeStyle = "#ffffff";
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r, 0);
  g.lineTo(0, r);
  g.lineTo(-r, 0);
  g.closePath();
  g.fill();
  g.stroke();
  g.font = `${r}px sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(GEM_SYMBOL[kind], 0, 0.3);
}

/** One frame's moving parts: invaders, the gem, the guards on the wall and pops. */
export function paintKeepMoving(
  ctx: CanvasRenderingContext2D,
  s: KeepState,
  heroes: readonly KidHero[],
  reduceMotion: boolean,
) {
  const slowed = s.powerKind === "slow";
  for (const v of s.invaders) {
    const slot = s.lanes[v.lane];
    const bob = reduceMotion ? 0 : Math.sin(s.elapsedMs / 180 + v.id) * 0.8;
    drawSprite(
      ctx,
      `keep-invader|${slot}|${slowed}`,
      v.x - INVADER_SIZE / 2,
      v.y - INVADER_SIZE / 2 + bob,
      INVADER_SIZE,
      INVADER_SIZE,
      (g) => paintInvader(g, slot, slowed),
    );
  }

  if (s.gem) {
    const gem = s.gem;
    const pulse = reduceMotion ? 0 : Math.sin(gem.ageMs / 150);
    const size = GEM_SIZE + pulse;
    const fading = gem.ageMs > KEEP_GEM_MS - 1500;
    if (fading) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(pulse);
    drawSprite(
      ctx,
      `keep-gem|${gem.kind}`,
      gem.x - size / 2,
      gem.y - size / 2,
      size,
      size,
      (g) => paintGem(g, gem.kind),
    );
    ctx.globalAlpha = 1;
  }

  if (s.powerKind === "shield") {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = "#5eead4";
    ctx.fillRect(0, KEEP_WALL_Y - 4, KEEP_WORLD.w, 4);
    ctx.globalAlpha = 1;
  }

  for (let lane = 0; lane < s.lanes.length; lane++) {
    const { x0, x1 } = laneBounds(s, lane);
    const hero = heroes[s.lanes[lane]];
    const pose: HeroPose =
      s.hitMs[lane] > 0 ? "oops" : s.cheerMs[lane] > 0 ? "jump" : "run";
    const wobble =
      !reduceMotion && s.hitMs[lane] > 0
        ? Math.sin(s.hitMs[lane] / 40) * 0.2
        : 0;
    const hop = !reduceMotion && s.cheerMs[lane] > 0 ? -2 : 0;
    drawHeroSprite(
      ctx,
      hero,
      pose,
      (x0 + x1) / 2,
      wallTop(s.wallHp[lane]) + 1 + hop,
      HERO_SIZE,
      wobble,
    );
  }

  for (const p of s.pops) {
    drawTextSprite(ctx, p.text, p.x, p.y, { size: 4.4, color: "#fef08a" });
  }
}

export function keepViewKey(s: KeepState | null): string {
  if (!s) return "none";
  return [
    s.score,
    s.wallHp.join(","),
    s.powerKind ?? "",
    Math.ceil(s.powerMs / 1000),
    s.over,
  ].join("|");
}

/**
 * Castle Keep: 1 to 3 kids side by side at the wall, each guarding their own lane of
 * the castle wall; tap invaders to knock them out, help a sibling's lane, grab power
 * gems. One fallen lane loses the game for everyone.
 */
export function CastleKeepGame({
  onScore,
  playerMemberId,
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const { heroes, startSlot } = useKidHeroes(playerMemberId);
  const { players, toggle, pickAll } = usePlayerPick(startSlot);
  const [state, change] = useLiveState<KeepState | null>(
    () => null,
    keepViewKey,
  );
  const { canvasRef, drawLayers, pointFrom } = usePlayfield(KEEP_WORLD);
  const reduceMotion = usePrefersReducedMotion();

  const over = state?.over ?? false;
  const running = state !== null && !over;
  const score = state?.score ?? 0;
  useReportScore(onScore, score, state === null || over);

  const paint = useCallback(
    (s: KeepState) =>
      drawLayers(
        `keep|${s.lanes.join(",")}|${s.wallHp.join(",")}|${heroes.map((h) => h.colorHex).join(",")}`,
        (ctx) => paintKeepStill(ctx, s, heroes),
        (ctx) => paintKeepMoving(ctx, s, heroes, reduceMotion),
      ),
    [drawLayers, heroes, reduceMotion],
  );

  useGameLoop((dt) => {
    const next = change((s) => (s ? tickKeep(s, dt, rng) : s));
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
    const next = change((s) => (s ? tapKeep(s, x, y) : s));
    if (next && next.events.length > 0) {
      for (const sound of next.events) playSound(sound);
      haptics.tap();
    }
  };

  const start = () => change(() => newKeepState({ players }));
  const laneSlots = state?.lanes ?? players;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-lg font-semibold text-foreground lg:text-2xl">
        <span>Score: {score}</span>
        <PlayersBar
          heroes={heroes}
          slots={laneSlots}
          extra={(slot, i) => {
            const hp = state?.wallHp[i] ?? KEEP_WALL_HP;
            return (
              <span
                role="img"
                aria-label={`${heroes[slot].name}'s wall: ${hp} of ${KEEP_WALL_HP} bricks`}
                className="text-sm lg:text-base"
              >
                {"🧱".repeat(hp)}
                <span className="opacity-30">
                  {"🧱".repeat(KEEP_WALL_HP - hp)}
                </span>
              </span>
            );
          }}
        />
        <span className="text-sm text-muted-foreground lg:text-lg">
          {state?.powerKind
            ? `${POWER_LABEL[state.powerKind]} ${Math.ceil(state.powerMs / 1000)}s`
            : "Guard your wall!"}
        </span>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-sky-900">
        <canvas
          ref={canvasRef}
          aria-label="Castle Keep play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={tap}
        />

        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/55 p-4 text-center">
            <p className="text-lg font-semibold text-white">
              Who's guarding the castle? Tap each kid playing.
            </p>
            <HeroPicker
              heroes={heroes}
              players={players}
              onToggle={toggle}
              onPickAll={pickAll}
              caption={(h) => `Stops ${INVADER_NAMES[h.slot]}`}
            />
            <p className="max-w-lg text-base font-medium text-white sm:text-lg">
              Each kid guards their own part of the wall: tap the invaders
              before they reach it, and help when a sibling's side gets busy.
              Grab the gems for team powers!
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
              The castle fell! Team score {state.score}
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
