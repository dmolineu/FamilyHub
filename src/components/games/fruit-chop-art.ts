/**
 * Fruit Chop's drawings: plain shapes in canvas, original art (no game's sprites). All
 * sizes are in game units; the playfield scales them to the screen.
 */
import type { Point } from "./engine/geometry";
import type { Fruit, FruitState, Piece } from "./logic/fruit-chop";
import { FRUIT_WORLD } from "./logic/fruit-chop";

interface FruitLook {
  rind: string;
  flesh: string;
  /** Watermelon stripes, lemon tips and so on. */
  detail?: "stripes" | "seeds" | "stem";
}

/** One look per kind (FRUIT_KINDS of them): orange, watermelon, apple, lime, plum, lemon. */
const LOOKS: FruitLook[] = [
  { rind: "#f28c18", flesh: "#ffc04d" },
  { rind: "#2e8b3d", flesh: "#ff4d5e", detail: "stripes" },
  { rind: "#d62f2f", flesh: "#fff3c4", detail: "stem" },
  { rind: "#5bbf2a", flesh: "#d8f59a" },
  { rind: "#7a3ea1", flesh: "#f2c94c", detail: "seeds" },
  { rind: "#f5d90a", flesh: "#fff6a8" },
];

function look(kind: number): FruitLook {
  return LOOKS[kind % LOOKS.length];
}

/**
 * Offscreen sprite cache for whole fruits and halves so the 2K wall Pi draws one
 * image blit per fruit instead of 5-8 vector arcs/strokes per fruit per frame.
 * Falls back to direct vector drawing when offscreen canvases are unavailable.
 */
const SPRITE_R = 48;
const SPRITE_PAD = 22;
const SPRITE_SIZE = (SPRITE_R + SPRITE_PAD) * 2;
const wholeSpriteCache = new Map<number, HTMLCanvasElement | null>();
const pieceSpriteCache = new Map<string, HTMLCanvasElement | null>();

function makeSpriteCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === "undefined") return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.translate(SPRITE_SIZE / 2, SPRITE_SIZE / 2);
    return { canvas, ctx };
  } catch {
    return null;
  }
}

function getWholeSprite(kind: number): HTMLCanvasElement | null {
  const key = kind % LOOKS.length;
  if (wholeSpriteCache.has(key)) return wholeSpriteCache.get(key) ?? null;
  const surface = makeSpriteCanvas();
  if (!surface) {
    wholeSpriteCache.set(key, null);
    return null;
  }
  drawWholeVector(surface.ctx, key, SPRITE_R);
  wholeSpriteCache.set(key, surface.canvas);
  return surface.canvas;
}

function getPieceSprite(kind: number, side: number): HTMLCanvasElement | null {
  const k = kind % LOOKS.length;
  const key = `${k}:${side === 1 ? 1 : -1}`;
  if (pieceSpriteCache.has(key)) return pieceSpriteCache.get(key) ?? null;
  const surface = makeSpriteCanvas();
  if (!surface) {
    pieceSpriteCache.set(key, null);
    return null;
  }
  drawPieceVector(surface.ctx, k, side, SPRITE_R);
  pieceSpriteCache.set(key, surface.canvas);
  return surface.canvas;
}

function drawWholeVector(
  ctx: CanvasRenderingContext2D,
  kind: number,
  r: number,
) {
  const { rind, detail } = look(kind);
  ctx.fillStyle = rind;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  if (detail === "stripes") {
    ctx.strokeStyle = "#1f6b2c";
    ctx.lineWidth = r * 0.18;
    for (const dx of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.ellipse(dx * r, 0, r * 0.12, r * 0.92, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // A shine and a leaf, so it reads as fruit and not a ball.
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();
  if (detail === "stem") {
    ctx.strokeStyle = "#5a3a1a";
    ctx.lineWidth = r * 0.12;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.lineTo(r * 0.1, -r * 1.25);
    ctx.stroke();
  }
  ctx.fillStyle = "#3f9e3a";
  ctx.beginPath();
  ctx.ellipse(r * 0.3, -r * 0.95, r * 0.35, r * 0.15, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawWhole(ctx: CanvasRenderingContext2D, f: Fruit) {
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(f.angle);
  const sprite = getWholeSprite(f.kind);
  if (sprite) {
    const scale = f.r / SPRITE_R;
    const drawSize = SPRITE_SIZE * scale;
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  } else {
    drawWholeVector(ctx, f.kind, f.r);
  }
  ctx.restore();
}

function drawBomb(ctx: CanvasRenderingContext2D, f: Fruit, nowMs: number) {
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.fillStyle = "#22252b";
  ctx.beginPath();
  ctx.arc(0, 0, f.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.arc(-f.r * 0.35, -f.r * 0.35, f.r * 0.25, 0, Math.PI * 2);
  ctx.fill();
  // A red band with an X, so nobody mistakes it for a plum.
  ctx.strokeStyle = "#e23b2e";
  ctx.lineWidth = f.r * 0.22;
  ctx.beginPath();
  ctx.moveTo(-f.r * 0.4, -f.r * 0.1);
  ctx.lineTo(f.r * 0.4, f.r * 0.5);
  ctx.moveTo(f.r * 0.4, -f.r * 0.1);
  ctx.lineTo(-f.r * 0.4, f.r * 0.5);
  ctx.stroke();
  ctx.strokeStyle = "#8b6b3a";
  ctx.lineWidth = f.r * 0.15;
  ctx.beginPath();
  ctx.moveTo(0, -f.r);
  ctx.quadraticCurveTo(f.r * 0.3, -f.r * 1.5, f.r * 0.6, -f.r * 1.45);
  ctx.stroke();
  // The spark flickers.
  const flicker = 0.6 + 0.4 * Math.sin(nowMs / 40);
  ctx.fillStyle = `rgba(255,190,40,${flicker})`;
  ctx.beginPath();
  ctx.arc(
    f.r * 0.65,
    -f.r * 1.45,
    f.r * 0.22 * (0.8 + flicker * 0.4),
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

function drawPieceVector(
  ctx: CanvasRenderingContext2D,
  kind: number,
  side: number,
  r: number,
) {
  const { rind, flesh, detail } = look(kind);
  // A half: the cut runs along the swipe, this half on one side of it.
  const start = side === 1 ? 0 : Math.PI;
  ctx.fillStyle = rind;
  ctx.beginPath();
  ctx.arc(0, 0, r, start, start + Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = flesh;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, start, start + Math.PI);
  ctx.closePath();
  ctx.fill();
  if (detail === "stripes" || detail === "seeds") {
    ctx.fillStyle = "#2b1a10";
    for (const t of [0.25, 0.5, 0.75]) {
      const a = start + Math.PI * t;
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(a) * r * 0.45,
        Math.sin(a) * r * 0.45,
        r * 0.07,
        r * 0.12,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
}

function drawPiece(ctx: CanvasRenderingContext2D, p: Piece) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const sprite = getPieceSprite(p.kind, p.side);
  if (sprite) {
    const scale = p.r / SPRITE_R;
    const drawSize = SPRITE_SIZE * scale;
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  } else {
    drawPieceVector(ctx, p.kind, p.side, p.r);
  }
  ctx.restore();
}

/** A finger's recent path, with the time of each point (ms). */
export type Trail = Array<Point & { t: number }>;

/** How long a blade's trail lingers. */
export const TRAIL_MS = 160;

/** How many brightness steps a trail fades in; each is one stroke. */
const TRAIL_BANDS = 3;

/**
 * A blade's trail, fading and thinning with age. Drawn in at most TRAIL_BANDS strokes
 * (oldest first, newest on top): a stroke per segment, each in its own style, made the
 * wall's Pi stutter while slicing (2026-12-12).
 */
function drawTrail(ctx: CanvasRenderingContext2D, trail: Trail, nowMs: number) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let band = 0; band < TRAIL_BANDS; band++) {
    // Band 0 holds the oldest segments (life up to 1/3), band 2 the newest.
    let drawn = false;
    ctx.beginPath();
    for (let i = 1; i < trail.length; i++) {
      const life = Math.max(0, 1 - (nowMs - trail[i].t) / TRAIL_MS);
      if (life <= 0) continue;
      const inBand = Math.min(TRAIL_BANDS - 1, Math.floor(life * TRAIL_BANDS));
      if (inBand !== band) continue;
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      drawn = true;
    }
    if (!drawn) continue;
    const life = (band + 0.5) / TRAIL_BANDS;
    ctx.strokeStyle = `rgba(255,255,255,${0.9 * life})`;
    ctx.lineWidth = 0.4 + 1.6 * life;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The still part: the board's wood-brown glow, as the CSS gradient behind the canvas
 * drew it (circle at 50% 40%, out to the farthest corner). Painted once into the cached
 * still layer and copied each frame: a see-through canvas over a CSS gradient held the
 * wall at 54 fps (2026-12-12). The fill runs past the board to cover the letterbox bars.
 */
export function paintFruitStill(ctx: CanvasRenderingContext2D) {
  const { w, h } = FRUIT_WORLD;
  const cx = w * 0.5;
  const cy = h * 0.4;
  const glow = ctx.createRadialGradient(
    cx,
    cy,
    0,
    cx,
    cy,
    Math.hypot(cx, h - cy),
  );
  glow.addColorStop(0, "#7a4a2a");
  glow.addColorStop(1, "#4a2a16");
  ctx.fillStyle = glow;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);
}

/** One frame: pieces behind, then fruit and bombs, the blades on top, then a bomb's flash. */
export function paintFruitChop(
  ctx: CanvasRenderingContext2D,
  state: FruitState,
  trails: Iterable<Trail>,
  nowMs: number,
  reduceMotion: boolean,
) {
  for (const p of state.pieces) drawPiece(ctx, p);
  for (const f of state.fruits) {
    if (f.bomb) drawBomb(ctx, f, nowMs);
    else drawWhole(ctx, f);
  }
  for (const trail of trails) drawTrail(ctx, trail, nowMs);
  if (state.flashMs > 0) {
    // A soft red wash; it doesn't move, so it stays even with reduced motion, but dimmer.
    const strength = (state.flashMs / 500) * (reduceMotion ? 0.2 : 0.4);
    ctx.fillStyle = `rgba(230,60,40,${strength})`;
    ctx.fillRect(0, 0, FRUIT_WORLD.w, FRUIT_WORLD.h);
  }
}
