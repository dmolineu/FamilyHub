/**
 * Small geometry for the action games. Everything is in game units (the play area is
 * a fixed size in these units, scaled to the screen), so the same rules run on a phone
 * and on the wall.
 */
export interface Point {
  x: number;
  y: number;
}

/** A box by its top-left corner and size. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** `v` kept between `lo` and `hi`. */
export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** How far `p` is from the nearest point of the segment from `a` to `b`. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * True when the segment from `a` to `b` touches the circle. Testing the whole segment,
 * not just its ends, is what lets a fast swipe slice what it passes over between two
 * pointer events.
 */
export function segmentHitsCircle(
  a: Point,
  b: Point,
  centre: Point,
  radius: number,
): boolean {
  return distanceToSegment(centre, a, b) <= radius;
}

/**
 * Where a circle touches a box: the unit normal of the side it hit (pointing out of the
 * box, toward the circle), or null when they don't touch. When the centre has got inside
 * the box, the side it is closest to wins, so a ball is always pushed back out the way
 * it came in.
 */
export function circleRectHit(
  centre: Point,
  radius: number,
  box: Box,
): { nx: number; ny: number } | null {
  const nearestX = clamp(centre.x, box.x, box.x + box.w);
  const nearestY = clamp(centre.y, box.y, box.y + box.h);
  const dx = centre.x - nearestX;
  const dy = centre.y - nearestY;
  if (dx === 0 && dy === 0) {
    const gaps = [
      { gap: centre.x - box.x, nx: -1, ny: 0 },
      { gap: box.x + box.w - centre.x, nx: 1, ny: 0 },
      { gap: centre.y - box.y, nx: 0, ny: -1 },
      { gap: box.y + box.h - centre.y, nx: 0, ny: 1 },
    ];
    const side = gaps.reduce((best, g) => (g.gap < best.gap ? g : best));
    return { nx: side.nx, ny: side.ny };
  }
  if (dx * dx + dy * dy > radius * radius) return null;
  // A corner hit bounces off the side it is more over, keeping bounces clean.
  if (Math.abs(dx) >= Math.abs(dy)) return { nx: Math.sign(dx), ny: 0 };
  return { nx: 0, ny: Math.sign(dy) };
}
