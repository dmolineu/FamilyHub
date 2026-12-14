/**
 * Small pictures drawn once and copied every frame, for the parts of a game that move
 * but never change shape: curved outlines, round blobs and text.
 *
 * Why: on the wall's Pi the graphics chip is the limit, and curves and text drawn fresh
 * every frame were what cost the frames. Tag-Team Dash fell to about 18 fps and Treasure
 * Drop's Sibling Vs to 38 until those parts were cached like this; both now hold 60
 * (measured on hubpi 2026-12-13). Where no off-screen canvas can be made (the tests, an
 * old browser) everything is drawn directly instead, so the game still works.
 */

/** Pixels per world unit in a cached sprite: sharp on the wall's 2560-wide panel. */
export const SPRITE_PX_PER_UNIT = 16;
/** Room around a sprite for outlines that spill past its box, in world units. */
const PAD = 1;

const cache = new Map<string, HTMLCanvasElement | null>();

/** Forgets every cached sprite (tests, or after a family's pictures change). */
export function clearSpriteCache(): void {
  cache.clear();
}

function spriteFor(
  key: string,
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D) => void,
): HTMLCanvasElement | null {
  if (cache.has(key)) return cache.get(key) ?? null;
  let canvas: HTMLCanvasElement | null = null;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = Math.ceil((w + 2 * PAD) * SPRITE_PX_PER_UNIT);
    c.height = Math.ceil((h + 2 * PAD) * SPRITE_PX_PER_UNIT);
    const g = c.getContext("2d");
    if (g) {
      g.scale(SPRITE_PX_PER_UNIT, SPRITE_PX_PER_UNIT);
      g.translate(PAD, PAD);
      paint(g);
      canvas = c;
    }
  }
  cache.set(key, canvas);
  return canvas;
}

/**
 * Draws the sprite `key` with its box's top-left corner at (x, y), `w` x `h` world units.
 * `paint` draws it from (0, 0) and runs only the first time a key is seen, so a key
 * must name everything that changes the picture (kind, colour, size).
 */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  key: string,
  x: number,
  y: number,
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D) => void,
): void {
  const sprite = spriteFor(key, w, h, paint);
  if (sprite) {
    ctx.drawImage(sprite, x - PAD, y - PAD, w + 2 * PAD, h + 2 * PAD);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  paint(ctx);
  ctx.restore();
}

export interface TextSpriteStyle {
  /** Letter height in world units. */
  size: number;
  color?: string;
  /** A darker copy just below and right, so the text reads on any background. */
  shadow?: string;
}

/** Draws `text` centred on (x, y) as a cached label. Keep the set of texts small. */
export function drawTextSprite(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style: TextSpriteStyle,
): void {
  const { size, color = "#ffffff", shadow = "#111827" } = style;
  const w = Math.max(size, text.length * size * 0.66);
  const h = size * 1.3;
  drawSprite(
    ctx,
    `text|${text}|${size}|${color}|${shadow}`,
    x - w / 2,
    y - h / 2,
    w,
    h,
    (g) => {
      g.font = `bold ${size}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = shadow;
      g.fillText(text, w / 2 + size * 0.07, h / 2 + size * 0.07);
      g.fillStyle = color;
      g.fillText(text, w / 2, h / 2);
    },
  );
}
