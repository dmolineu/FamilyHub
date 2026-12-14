import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import { useUploadPhoto } from "@/api";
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
  bedBounds,
  GARDEN_BLOOM,
  GARDEN_ROUND_MS,
  GARDEN_ROW_Y,
  GARDEN_WORLD,
  type GardenState,
  gardenBlooms,
  newGardenState,
  plotCenter,
  tapGarden,
  tickGarden,
} from "./logic/garden-grow";
import type { HeroSlot } from "./logic/tag-team-dash";
import { useReportScore } from "./use-report-score";

const PLANT_W = 12;
const PLANT_H = 16;
const WEED_W = 10;
const WEED_H = 8;
const DROP_W = 4;
const DROP_H = 5;
const GARDENER_SIZE = 10;
/** Top of each bed's name sign; the gardener stands beside it. */
const SIGN_Y = 36;
/** The saved picture: 1920 x 1080, the most a wall photo needs (see prepare-photo.ts). */
const PICTURE_SCALE = 12;

/** What grows in each hero's bed, matching their theme. */
const PLANT_NAMES: Record<HeroSlot, string> = {
  0: "Sports-ball trees",
  1: "Unicorn flowers",
  2: "Dino ferns",
};

function secondsLeftOf(s: GardenState | null): number {
  return s
    ? Math.max(0, Math.ceil((GARDEN_ROUND_MS - s.elapsedMs) / 1000))
    : GARDEN_ROUND_MS / 1000;
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Sky, sun, fence, each bed's soil, border in its gardener's colour, and name sign. */
export function paintGardenStill(
  ctx: CanvasRenderingContext2D,
  s: GardenState,
  heroes: readonly KidHero[],
) {
  const { w, h } = GARDEN_WORLD;
  const sky = ctx.createLinearGradient(0, 0, 0, 40);
  sky.addColorStop(0, "#7dd3fc");
  sky.addColorStop(1, "#ecfccb");
  ctx.fillStyle = sky;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(140, 12, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#86efac";
  ctx.fillRect(-w, 34, 3 * w, 2 * h);
  // Picket fence.
  ctx.fillStyle = "#fafaf9";
  for (let x = -w; x < 2 * w; x += 5) ctx.fillRect(x, 26, 3, 10);
  ctx.fillRect(-w, 29, 3 * w, 1.2);

  for (let bed = 0; bed < s.beds.length; bed++) {
    const { x0, x1 } = bedBounds(s, bed);
    const hero = heroes[s.beds[bed]];
    ctx.fillStyle = hero.colorHex;
    ctx.fillRect(x0 + 2, 41, x1 - x0 - 4, 44);
    ctx.fillStyle = "#78350f";
    ctx.fillRect(x0 + 3.2, 42.2, x1 - x0 - 6.4, 41.6);
    ctx.fillStyle = "#92400e";
    for (let y = 46; y < 84; y += 5)
      ctx.fillRect(x0 + 3.2, y, x1 - x0 - 6.4, 0.4);
    // The bed's sign.
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect((x0 + x1) / 2 - 12, SIGN_Y, 24, 5);
    ctx.font = "bold 3.2px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#78350f";
    ctx.fillText(hero.name.slice(0, 12), (x0 + x1) / 2, 38.6);
  }
  ctx.fillStyle = "#451a03";
  s.plots.forEach((_, i) => {
    const c = plotCenter(s, i);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 1.5, 4.5, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A plant of a hero's kind at a stage, its box's top-left at (0, 0), base at the bottom middle. */
function paintPlant(
  g: CanvasRenderingContext2D,
  slot: HeroSlot,
  stage: number,
) {
  const cx = PLANT_W / 2;
  const base = PLANT_H;
  // Stem: taller each stage.
  const height = [2.5, 6, 10, 13][Math.min(stage, 3)];
  g.fillStyle = "#15803d";
  g.fillRect(cx - 0.4, base - height, 0.8, height);
  if (stage === 0) {
    g.beginPath();
    g.ellipse(cx - 1, base - 2.5, 1.2, 0.6, -0.5, 0, Math.PI * 2);
    g.ellipse(cx + 1, base - 2.5, 1.2, 0.6, 0.5, 0, Math.PI * 2);
    g.fill();
    return;
  }
  if (slot === 2) {
    // Dino fern: fronds on both sides, a spotted egg when it blooms.
    g.fillStyle = "#16a34a";
    const fronds = stage === 1 ? 2 : stage === 2 ? 4 : 5;
    for (let i = 0; i < fronds; i++) {
      const y = base - 2 - i * 2.4;
      g.beginPath();
      g.ellipse(cx - 2.6, y, 2.6, 0.9, -0.4, 0, Math.PI * 2);
      g.ellipse(cx + 2.6, y, 2.6, 0.9, 0.4, 0, Math.PI * 2);
      g.fill();
    }
    if (stage >= GARDEN_BLOOM) {
      g.fillStyle = "#fef3c7";
      g.beginPath();
      g.ellipse(cx, base - height - 1.6, 2, 2.6, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#22c55e";
      g.beginPath();
      g.arc(cx - 0.7, base - height - 2.2, 0.5, 0, Math.PI * 2);
      g.arc(cx + 0.8, base - height - 1, 0.45, 0, Math.PI * 2);
      g.fill();
    }
    return;
  }
  // Leaves for the tree and the flower.
  g.fillStyle = "#22c55e";
  g.beginPath();
  g.ellipse(cx - 1.8, base - height * 0.45, 1.8, 0.8, -0.5, 0, Math.PI * 2);
  g.ellipse(cx + 1.8, base - height * 0.6, 1.8, 0.8, 0.5, 0, Math.PI * 2);
  g.fill();
  if (stage === 1) return;
  const top = base - height;
  if (slot === 0) {
    // Sports-ball tree: a round crown, balls on it when it blooms.
    g.fillStyle = "#16a34a";
    g.beginPath();
    g.arc(cx, top, stage === 2 ? 3 : 4.6, 0, Math.PI * 2);
    g.fill();
    if (stage >= GARDEN_BLOOM) {
      const balls: [number, number, string][] = [
        [-2.2, -0.6, "#f97316"],
        [1.8, -1.6, "#facc15"],
        [0.6, 1.8, "#f8fafc"],
      ];
      for (const [dx, dy, c] of balls) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(cx + dx, top + dy, 1.1, 0, Math.PI * 2);
        g.fill();
      }
    }
    return;
  }
  // Unicorn flower: a bud, then rainbow petals around a gold middle.
  if (stage === 2) {
    g.fillStyle = "#f9a8d4";
    g.beginPath();
    g.ellipse(cx, top, 1.4, 2, 0, 0, Math.PI * 2);
    g.fill();
    return;
  }
  const petals = [
    "#f472b6",
    "#a78bfa",
    "#60a5fa",
    "#4ade80",
    "#facc15",
    "#fb923c",
  ];
  petals.forEach((c, i) => {
    const a = (i / petals.length) * Math.PI * 2;
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(
      cx + Math.cos(a) * 2.2,
      top + Math.sin(a) * 2.2,
      1.6,
      1.1,
      a,
      0,
      Math.PI * 2,
    );
    g.fill();
  });
  g.fillStyle = "#fde047";
  g.beginPath();
  g.arc(cx, top, 1.2, 0, Math.PI * 2);
  g.fill();
}

/** A weed: a dark, spiky pest with little eyes, so kids can tell it from a sprout. */
function paintWeed(g: CanvasRenderingContext2D) {
  g.fillStyle = "#3f6212";
  g.beginPath();
  g.moveTo(0.4, WEED_H);
  for (let i = 0; i <= 6; i++) {
    const x = 0.4 + (i * (WEED_W - 0.8)) / 6;
    g.lineTo(x, i % 2 === 0 ? 0.6 + (i === 3 ? 0 : 1.6) : 3.6);
  }
  g.lineTo(WEED_W - 0.4, WEED_H);
  g.closePath();
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(3.6, 5, 0.9, 0, Math.PI * 2);
  g.arc(6.4, 5, 0.9, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#111827";
  g.beginPath();
  g.arc(3.8, 5.2, 0.4, 0, Math.PI * 2);
  g.arc(6.2, 5.2, 0.4, 0, Math.PI * 2);
  g.fill();
}

function paintDrop(g: CanvasRenderingContext2D) {
  g.fillStyle = "#3b82f6";
  g.strokeStyle = "#ffffff";
  g.lineWidth = 0.4;
  g.beginPath();
  g.moveTo(DROP_W / 2, 0.2);
  g.quadraticCurveTo(DROP_W, DROP_H * 0.6, DROP_W / 2, DROP_H - 0.2);
  g.quadraticCurveTo(0, DROP_H * 0.6, DROP_W / 2, 0.2);
  g.fill();
  g.stroke();
}

/**
 * One frame's moving parts: plants by stage, weeds, water drops over thirsty plants,
 * the gardeners and pops. For the saved picture, drops and pops are left out.
 */
export function paintGardenMoving(
  ctx: CanvasRenderingContext2D,
  s: GardenState,
  heroes: readonly KidHero[],
  reduceMotion: boolean,
  forPicture = false,
) {
  s.plots.forEach((plot, i) => {
    const c = plotCenter(s, i);
    if (plot.kind === "weed") {
      drawSprite(
        ctx,
        "garden-weed",
        c.x - WEED_W / 2,
        c.y + 1.5 - WEED_H,
        WEED_W,
        WEED_H,
        paintWeed,
      );
      return;
    }
    if (plot.kind !== "plant") return;
    const slot = s.beds[plot.bed];
    const stage = Math.min(plot.stage, GARDEN_BLOOM);
    drawSprite(
      ctx,
      `garden-plant|${slot}|${stage}`,
      c.x - PLANT_W / 2,
      c.y + 1.5 - PLANT_H,
      PLANT_W,
      PLANT_H,
      (g) => paintPlant(g, slot, stage),
    );
    if (plot.thirsty && !forPicture) {
      const bob = reduceMotion ? 0 : Math.sin(s.elapsedMs / 200 + i) * 0.7;
      drawSprite(
        ctx,
        "garden-drop",
        c.x + 3,
        c.y - 12 + bob,
        DROP_W,
        DROP_H,
        paintDrop,
      );
    }
  });

  // Each gardener stands on the grass beside their bed's sign, clear of the plots.
  for (let bed = 0; bed < s.beds.length; bed++) {
    const { x0, x1 } = bedBounds(s, bed);
    const cheering = s.cheerMs[bed] > 0;
    drawHeroSprite(
      ctx,
      heroes[s.beds[bed]],
      cheering ? "jump" : "run",
      (x0 + x1) / 2 - 17,
      SIGN_Y - 0.5 + (cheering && !reduceMotion ? -1.5 : 0),
      GARDENER_SIZE,
    );
  }

  if (forPicture) return;
  for (const p of s.pops) {
    drawTextSprite(ctx, p.text, p.x, p.y, { size: 4, color: "#fef08a" });
  }
}

const NO_PICTURES = { run: null, jump: null, oops: null };

/**
 * The finished garden as a 1920 x 1080 JPEG, with a caption. If the kids' pictures
 * can't be copied into it (a picture from another site taints the canvas), it is made
 * again with their plain badges. Null when this browser can't draw one.
 */
export async function makeGardenPicture(
  s: GardenState,
  heroes: readonly KidHero[],
  when: Date,
): Promise<Blob | null> {
  const attempt = (withPictures: boolean) =>
    new Promise<Blob | null>((resolve) => {
      if (typeof document === "undefined") {
        resolve(null);
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = GARDEN_WORLD.w * PICTURE_SCALE;
      canvas.height = GARDEN_WORLD.h * PICTURE_SCALE;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      const shown = withPictures
        ? heroes
        : heroes.map((h) => ({ ...h, portraitSrc: null, poses: NO_PICTURES }));
      ctx.scale(PICTURE_SCALE, PICTURE_SCALE);
      paintGardenStill(ctx, s, shown);
      paintGardenMoving(ctx, s, shown, true, true);
      const names = s.beds.map((slot) => shown[slot].name);
      const by =
        names.length > 1
          ? `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`
          : names[0];
      const day = when.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      });
      ctx.font = "bold 5px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(`Our garden, ${day}`, 4, 4);
      ctx.font = "3.6px sans-serif";
      ctx.fillText(`by ${by} · ${gardenBlooms(s)} blooms`, 4, 11);
      try {
        canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9);
      } catch {
        resolve(null);
      }
    });
  return (await attempt(true)) ?? (await attempt(false));
}

export function gardenViewKey(s: GardenState | null): string {
  if (!s) return "none";
  return [s.score, secondsLeftOf(s), s.over].join("|");
}

type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * Garden Grow: a calm 90-second round tending a shared garden, one bed per kid; the
 * finished garden can be saved to the family's photos for the wall's slideshow.
 */
export function GardenGrowGame({
  onScore,
  playerMemberId,
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const { heroes, startSlot } = useKidHeroes(playerMemberId);
  const { players, toggle, pickAll } = usePlayerPick(startSlot);
  const [state, change] = useLiveState<GardenState | null>(
    () => null,
    gardenViewKey,
  );
  const [save, setSave] = useState<SaveState>("idle");
  const upload = useUploadPhoto();
  const { canvasRef, drawLayers, pointFrom } = usePlayfield(GARDEN_WORLD);
  const reduceMotion = usePrefersReducedMotion();

  const over = state?.over ?? false;
  const running = state !== null && !over;
  const score = state?.score ?? 0;
  useReportScore(onScore, score, state === null || over);

  const paint = useCallback(
    (s: GardenState) =>
      drawLayers(
        `garden|${s.beds.join(",")}|${heroes.map((h) => `${h.colorHex}${h.name}`).join(",")}`,
        (ctx) => paintGardenStill(ctx, s, heroes),
        (ctx) => paintGardenMoving(ctx, s, heroes, reduceMotion),
      ),
    [drawLayers, heroes, reduceMotion],
  );

  useGameLoop((dt) => {
    const next = change((s) => (s ? tickGarden(s, dt, rng) : s));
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
    const next = change((s) => (s ? tapGarden(s, x, y) : s));
    if (next && next.events.length > 0) {
      for (const sound of next.events) playSound(sound);
      haptics.tap();
    }
  };

  const start = () => {
    setSave("idle");
    change(() => newGardenState({ players }));
  };

  const saveToPhotos = async () => {
    if (!state) return;
    setSave("saving");
    const picture = await makeGardenPicture(state, heroes, new Date());
    if (!picture) {
      setSave("failed");
      return;
    }
    try {
      await upload.mutateAsync(picture);
      setSave("saved");
    } catch {
      setSave("failed");
    }
  };

  const slots = state?.beds ?? players;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-lg font-semibold text-foreground lg:text-2xl">
        <span>Score: {score}</span>
        <PlayersBar heroes={heroes} slots={slots} />
        <span>{clock(secondsLeftOf(state))} left</span>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-lime-100">
        <canvas
          ref={canvasRef}
          aria-label="Garden Grow play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={tap}
        />

        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/55 p-4 text-center">
            <p className="text-lg font-semibold text-white">
              Who's gardening? Tap each kid playing.
            </p>
            <HeroPicker
              heroes={heroes}
              players={players}
              onToggle={toggle}
              onPickAll={pickAll}
              caption={(h) => PLANT_NAMES[h.slot]}
            />
            <p className="max-w-lg text-base font-medium text-white sm:text-lg">
              Each kid has a garden bed. Tap a plot to plant a seed, tap the
              water drops to water, and pull the weeds. Three waterings and it
              blooms!
            </p>
            <Button className="min-h-14 w-48 text-lg" onClick={start}>
              Start
            </Button>
          </div>
        )}

        {over && state && (
          <div
            role="status"
            className="absolute inset-x-0 top-0 flex flex-col items-center gap-2 bg-black/55 p-3 text-center"
          >
            <p className="text-2xl font-bold text-white lg:text-3xl">
              The garden's done! Team score {state.score} ·{" "}
              {gardenBlooms(state)} blooms
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {save === "saved" ? (
                <span className="text-lg font-semibold text-lime-200">
                  Saved to Photos
                </span>
              ) : (
                <Button
                  className="min-h-12 text-lg"
                  disabled={save === "saving"}
                  onClick={saveToPhotos}
                >
                  {save === "saving" ? "Saving…" : "Save to Photos"}
                </Button>
              )}
              <Button
                variant="secondary"
                className="min-h-12 text-lg"
                onClick={start}
              >
                Again
              </Button>
              <Button
                variant="secondary"
                className="min-h-12 text-lg"
                onClick={() => {
                  setSave("idle");
                  change(() => null);
                }}
              >
                Pick players
              </Button>
            </div>
            {save === "failed" && (
              <p className="text-base text-amber-200">
                Couldn't save the picture. Try again?
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
