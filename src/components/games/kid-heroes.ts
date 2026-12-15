/**
 * Shared 3-hero roster and sprite helpers for Tag-Team Dash and Treasure Drop.
 *
 * Keeps the public app 100% generic: heroes come from the logged-in family's KID
 * members (ordered as stored in FamilyHub), and their custom cartoon portraits and
 * action poses (`<slug>`, `<slug>-run`, `<slug>-jump`, `<slug>-oops`) are matched
 * dynamically from any imported `.familyavatars.json` character pack. When no pack
 * sprite is loaded (tests or families without a custom pack), crisp offscreen-cached
 * cartoon fallback sprites keep both games fast and readable at 60 fps on hubpi.
 */
import { useMemo } from "react";
import {
  useAvatarPackDocuments,
  useAvatarPacks,
  useFamilyMembers,
} from "@/api";
import { parseAvatar } from "@/lib/avatars";
import { memberColor } from "@/lib/member-color";
import type { HeroSlot } from "./logic/tag-team-dash";

export type HeroPose = "run" | "jump" | "oops";

export interface KidHero {
  slot: HeroSlot;
  memberId: string | null;
  name: string;
  colorHex: string;
  powerLabel: string;
  itemLabel: string;
  portraitSrc: string | null;
  poses: Record<HeroPose, string | null>;
}

const FALLBACK_HEROES: ReadonlyArray<{
  name: string;
  colorHex: string;
  powerLabel: string;
  itemLabel: string;
}> = [
  {
    name: "Dash",
    colorHex: "#dc2626",
    powerLabel: "All-Star Blitz",
    itemLabel: "Sports",
  },
  {
    name: "Spark",
    colorHex: "#ec4899",
    powerLabel: "Rainbow Magnet",
    itemLabel: "Unicorn Art",
  },
  {
    name: "Scout",
    colorHex: "#0d9488",
    powerLabel: "Dino Shield",
    itemLabel: "Dino & Knight",
  },
];

/** Normalizes a member's display name to a pack key prefix (e.g. "Maya Lou" -> "maya-lou"). */
export function memberSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Pre-decoded HTMLImageElement cache so 60 fps loops never re-decode data URLs. */
const imageCache = new Map<string, HTMLImageElement>();

export function getLoadedImage(src: string | null): HTMLImageElement | null {
  if (!src || typeof Image === "undefined") return null;
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    imageCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * Resolves the 3 kid hero slots and the preferred starting slot for the active session.
 */
export function useKidHeroes(playerMemberId?: string): {
  heroes: [KidHero, KidHero, KidHero];
  startSlot: HeroSlot;
} {
  const members = useFamilyMembers();
  const summaries = useAvatarPacks().data ?? [];
  const { packs } = useAvatarPackDocuments(summaries);

  return useMemo(() => {
    const byKey = new Map<string, string>();
    for (const { document } of packs) {
      for (const ch of document.characters) {
        const key = ch.key.trim().toLowerCase();
        if (!byKey.has(key)) byKey.set(key, ch.image);
      }
    }

    const kids = members.filter((m) => m.role === "KID");
    const chosen = [...kids, ...members.filter((m) => m.role !== "KID")].slice(
      0,
      3,
    );

    const heroes = ([0, 1, 2] as const).map((slot): KidHero => {
      const member = chosen[slot];
      const fallback = FALLBACK_HEROES[slot];
      if (!member) {
        return {
          slot,
          memberId: null,
          name: fallback.name,
          colorHex: fallback.colorHex,
          powerLabel: fallback.powerLabel,
          itemLabel: fallback.itemLabel,
          portraitSrc: null,
          poses: { run: null, jump: null, oops: null },
        };
      }
      const slug = memberSlug(member.name);
      const parsed = parseAvatar(member.avatarUrl);
      const memberImg = parsed.kind === "image" ? parsed.src : null;
      const portraitSrc = byKey.get(slug) ?? memberImg;
      const runSrc = byKey.get(`${slug}-run`) ?? portraitSrc;
      const jumpSrc = byKey.get(`${slug}-jump`) ?? runSrc;
      const oopsSrc = byKey.get(`${slug}-oops`) ?? portraitSrc;

      // Kick off eager decoding once so sprites are ready before the first frame.
      getLoadedImage(portraitSrc);
      getLoadedImage(runSrc);
      getLoadedImage(jumpSrc);
      getLoadedImage(oopsSrc);

      return {
        slot,
        memberId: member.id,
        name: member.name,
        colorHex: memberColor(member.color).hex || fallback.colorHex,
        powerLabel: fallback.powerLabel,
        itemLabel: fallback.itemLabel,
        portraitSrc,
        poses: { run: runSrc, jump: jumpSrc, oops: oopsSrc },
      };
    }) as [KidHero, KidHero, KidHero];

    const foundIdx = playerMemberId
      ? heroes.findIndex((h) => h.memberId === playerMemberId)
      : -1;
    const startSlot = (foundIdx >= 0 ? foundIdx : 0) as HeroSlot;
    return { heroes, startSlot };
  }, [members, packs, playerMemberId]);
}

// ---------------------------------------------------------------------------
// Offscreen-cached vector fallbacks & game item sprites (60 fps on Pi 5)
// ---------------------------------------------------------------------------

const ICON_PX = 96;
const iconCache = new Map<string, HTMLCanvasElement | null>();

function getCachedCanvas(
  key: string,
  drawFn: (ctx: CanvasRenderingContext2D, r: number) => void,
): HTMLCanvasElement | null {
  if (iconCache.has(key)) return iconCache.get(key) ?? null;
  if (typeof document === "undefined") {
    iconCache.set(key, null);
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = ICON_PX;
    canvas.height = ICON_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      iconCache.set(key, null);
      return null;
    }
    ctx.translate(ICON_PX / 2, ICON_PX / 2);
    drawFn(ctx, ICON_PX * 0.36);
    iconCache.set(key, canvas);
    return canvas;
  } catch {
    iconCache.set(key, null);
    return null;
  }
}

function paintStarPath(
  ctx: CanvasRenderingContext2D,
  rOut: number,
  rIn: number,
  fill: string,
  stroke = "#2b2430",
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? rOut : rIn;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = rOut * 0.14;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function paintThemedVector(
  ctx: CanvasRenderingContext2D,
  slot: HeroSlot,
  r: number,
) {
  const ink = "#2b2430";
  if (slot === 0) {
    // Sports football with white laces
    ctx.save();
    ctx.rotate(-0.35);
    ctx.fillStyle = "#b45309";
    ctx.strokeStyle = ink;
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.52);
    ctx.lineTo(-r * 0.55, r * 0.52);
    ctx.moveTo(r * 0.55, -r * 0.52);
    ctx.lineTo(r * 0.55, r * 0.52);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = r * 0.12;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, 0);
    ctx.lineTo(r * 0.3, 0);
    for (const lx of [-0.18, 0, 0.18]) {
      ctx.moveTo(lx * r, -r * 0.18);
      ctx.lineTo(lx * r, r * 0.18);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (slot === 1) {
    // Pink unicorn magic star gem
    paintStarPath(ctx, r * 1.05, r * 0.48, "#f472b6", ink);
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Spotted dino egg (cream + forest-green spots)
  ctx.fillStyle = "#fef3c7";
  ctx.strokeStyle = ink;
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.06, r * 0.78, r * 0.98, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#16a34a";
  for (const [sx, sy, sr] of [
    [-0.28, -0.25, 0.22],
    [0.25, 0.05, 0.25],
    [-0.18, 0.4, 0.19],
    [0.18, -0.45, 0.16],
  ]) {
    ctx.beginPath();
    ctx.arc(sx * r, sy * r, sr * r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintHazardVector(ctx: CanvasRenderingContext2D, r: number) {
  // Silly brown mud splat with goofy googly eyes
  ctx.fillStyle = "#713f12";
  ctx.strokeStyle = "#2b2430";
  ctx.lineWidth = r * 0.15;
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const ang = (i * Math.PI * 2) / 14;
    const rr = i % 2 === 0 ? r * 1.02 : r * 0.68;
    const px = Math.cos(ang) * rr;
    const py = Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Googly eyes
  for (const ex of [-0.28, 0.28]) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex * r, -0.1 * r, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.arc((ex + 0.05) * r, -0.06 * r, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintHighFiveVector(ctx: CanvasRenderingContext2D, r: number) {
  ctx.fillStyle = "#38bdf8";
  ctx.strokeStyle = "#2b2430";
  ctx.lineWidth = r * 0.15;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  paintStarPath(ctx, r * 0.65, r * 0.3, "#facc15", "#2b2430");
}

export function drawGameIcon(
  ctx: CanvasRenderingContext2D,
  kind: "star" | "themed" | "hazard" | "highfive",
  slot: HeroSlot,
  x: number,
  y: number,
  size: number,
) {
  const key = kind === "themed" ? `themed:${slot}` : kind;
  const sprite = getCachedCanvas(key, (c, r) => {
    if (kind === "star") paintStarPath(c, r, r * 0.45, "#facc15");
    else if (kind === "themed") paintThemedVector(c, slot, r);
    else if (kind === "hazard") paintHazardVector(c, r);
    else paintHighFiveVector(c, r);
  });
  if (sprite) {
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  if (kind === "star") paintStarPath(ctx, size * 0.42, size * 0.2, "#facc15");
  else if (kind === "themed") paintThemedVector(ctx, slot, size * 0.42);
  else if (kind === "hazard") paintHazardVector(ctx, size * 0.42);
  else paintHighFiveVector(ctx, size * 0.42);
  ctx.restore();
}

/**
 * Draws a hero sprite centered horizontally at `x` with feet resting on `feetY`.
 * Uses the imported cartoon pose image when available, else a crisp cel-shaded badge.
 * `mirrored` flips the pose image left-to-right (a hero facing left); the letter
 * badge is never mirrored, as a backwards letter would look wrong.
 */
export function drawHeroSprite(
  ctx: CanvasRenderingContext2D,
  hero: KidHero,
  pose: HeroPose,
  x: number,
  feetY: number,
  size: number,
  wobbleAngle = 0,
  mirrored = false,
) {
  const img = getLoadedImage(hero.poses[pose]);
  ctx.save();
  ctx.translate(x, feetY - size / 2);
  if (wobbleAngle !== 0) ctx.rotate(wobbleAngle);
  if (mirrored && img) ctx.scale(-1, 1);
  const disc = img ? null : fallbackDisc(hero, size);
  if (img) {
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
  } else if (disc) {
    ctx.drawImage(disc, -size / 2, -size / 2, size, size);
  } else {
    paintFallbackDisc(ctx, hero, size);
  }
  ctx.restore();
}

/** Pixels per world unit for cached sprites: sharp on the wall's 2560-wide panel. */
const SPRITE_PX_PER_UNIT = 16;
const discCache = new Map<string, HTMLCanvasElement | null>();

/** The plain hero badge used when no pack picture is loaded, centred on (0, 0). */
function paintFallbackDisc(
  ctx: CanvasRenderingContext2D,
  hero: KidHero,
  size: number,
) {
  const r = size * 0.42;
  ctx.fillStyle = hero.colorHex;
  ctx.strokeStyle = "#1f2937";
  ctx.lineWidth = size * 0.06;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${Math.round(size * 0.4)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(hero.name.charAt(0).toUpperCase(), 0, 1);
}

/**
 * The fallback badge drawn once into a small canvas. On the wall's Pi a circle outline
 * and a letter drawn fresh every frame held Tag-Team Dash at 22-38 fps (measured
 * 2026-12-13); copying a cached image is cheap. Null where no canvas can be made.
 */
function fallbackDisc(hero: KidHero, size: number): HTMLCanvasElement | null {
  const key = `${hero.colorHex}|${hero.name.charAt(0)}|${size}`;
  if (discCache.has(key)) return discCache.get(key) ?? null;
  let canvas: HTMLCanvasElement | null = null;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * SPRITE_PX_PER_UNIT);
    const g = c.getContext("2d");
    if (g) {
      g.scale(SPRITE_PX_PER_UNIT, SPRITE_PX_PER_UNIT);
      g.translate(size / 2, size / 2);
      paintFallbackDisc(g, hero, size);
      canvas = c;
    }
  }
  discCache.set(key, canvas);
  return canvas;
}
