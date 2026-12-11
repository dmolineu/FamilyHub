/**
 * Air Hockey: two mallets and a puck on a 160 x 90 table, goals in the middle of each
 * end, first to seven. Left plays right: two people at the wall, each finger moving the
 * mallet on the side it touched, or one person against the hub. Pure state; everything
 * moves in small steps (mallets included, so a fast swipe can't pass through the puck).
 * `events` lists the sounds the last change made.
 */
import type { SoundName } from "@/lib/game-sound";
import { clamp, type Point } from "../engine/geometry";

export const HOCKEY_WORLD = { w: 160, h: 90 } as const;
export const MALLET_R = 7;
export const PUCK_R = 4;
export const WIN_SCORE = 7;
/** Half the height of each goal mouth. */
export const GOAL_HALF = 15;
/** The hub's mallet speed, units per ms: quick, but a child's swipe is quicker. */
export const HUB_SPEED = 0.09;
/** The fastest a puck goes: about three-quarters of a second end to end. */
const MAX_PUCK = 0.22;
/** How much speed the puck keeps per ms: it slows down by about a quarter a second. */
const FRICTION = 0.9997;
/** How bouncy a mallet hit is. */
const BOUNCE = 0.9;
/** The pause after a goal before play goes on. */
export const GOAL_PAUSE_MS = 900;
/**
 * A puck that stays within STILL_MOVE units this long is served again from the middle
 * of its own half, with no point: a puck in a corner can't always be reached (the hub's
 * mallet pinned one there, 2026-12-10).
 */
export const STILL_MS = 3000;
const STILL_MOVE = 3;

export type Side = "left" | "right";

export interface Mallet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where the player's finger (or the hub) wants it. */
  tx: number;
  ty: number;
}

export interface Puck {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface HockeyState {
  left: Mallet;
  right: Mallet;
  puck: Puck;
  scores: Record<Side, number>;
  winner: Side | null;
  /** Counts down after a goal; the puck waits until it reaches 0. */
  pauseMs: number;
  /** The hub plays the right side. */
  hub: boolean;
  /** Where the puck was when it last moved more than STILL_MOVE, and how long since. */
  stillFrom: Point;
  stillMs: number;
  events: SoundName[];
}

const MID = HOCKEY_WORLD.w / 2;
const CENTRE_Y = HOCKEY_WORLD.h / 2;

function malletAt(x: number): Mallet {
  return { x, y: CENTRE_Y, vx: 0, vy: 0, tx: x, ty: CENTRE_Y };
}

export function newHockeyState(hub: boolean): HockeyState {
  return {
    left: malletAt(25),
    right: malletAt(HOCKEY_WORLD.w - 25),
    puck: { x: MID, y: CENTRE_Y, vx: 0, vy: 0 },
    scores: { left: 0, right: 0 },
    winner: null,
    pauseMs: 0,
    hub,
    stillFrom: { x: MID, y: CENTRE_Y },
    stillMs: 0,
    events: [],
  };
}

/** A point kept on one side's half of the table. */
function onHalf(side: Side, p: Point): Point {
  const [lo, hi] =
    side === "left"
      ? [MALLET_R, MID - MALLET_R]
      : [MID + MALLET_R, HOCKEY_WORLD.w - MALLET_R];
  return {
    x: clamp(p.x, lo, hi),
    y: clamp(p.y, MALLET_R, HOCKEY_WORLD.h - MALLET_R),
  };
}

/** Points one side's mallet at a place; it gets there on the next frame. */
export function aim(
  state: HockeyState,
  side: Side,
  target: Point,
): HockeyState {
  if (state.winner) return state;
  return { ...state, [side]: { ...state[side], tx: target.x, ty: target.y } };
}

/**
 * Where the hub wants its mallet: behind the puck, lined up to hit it toward the left
 * goal, when the puck is on or near its half; otherwise back in front of its own goal.
 */
function hubTarget(state: HockeyState): Point {
  const { puck } = state;
  // In a corner of its end there is no "behind" to reach: pressing on would pin the
  // puck against the walls, so the hub waits in front of its goal (the still-puck rule
  // serves it again).
  const inCorner =
    puck.x > HOCKEY_WORLD.w - 2 * MALLET_R &&
    (puck.y < 2 * MALLET_R || puck.y > HOCKEY_WORLD.h - 2 * MALLET_R);
  if (puck.x >= MID - 20 && !inCorner) {
    const dx = puck.x;
    const dy = puck.y - CENTRE_Y;
    const length = Math.hypot(dx, dy) || 1;
    const reach = (MALLET_R + PUCK_R) * 0.9;
    return {
      x: puck.x + (dx / length) * reach,
      y: puck.y + (dy / length) * reach,
    };
  }
  return {
    x: HOCKEY_WORLD.w - 15,
    y: clamp(puck.y, CENTRE_Y - 20, CENTRE_Y + 20),
  };
}

/** Where a mallet ends this frame: at its target, or as far as the hub may move. */
function nextPosition(m: Mallet, side: Side, limit: number | null): Point {
  const target = onHalf(side, { x: m.tx, y: m.ty });
  if (limit === null) return target;
  const dx = target.x - m.x;
  const dy = target.y - m.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= limit) return target;
  return { x: m.x + (dx / distance) * limit, y: m.y + (dy / distance) * limit };
}

function inMouth(y: number): boolean {
  return Math.abs(y - CENTRE_Y) <= GOAL_HALF;
}

/** Moves time on: mallets go where they are aimed, the puck flies, bounces and scores. */
export function tick(state: HockeyState, dtMs: number): HockeyState {
  if (state.winner || dtMs <= 0) return { ...state, events: [] };

  let s = state;
  if (s.hub) {
    const t = hubTarget(s);
    s = { ...s, right: { ...s.right, tx: t.x, ty: t.y } };
  }
  const from = {
    left: { x: s.left.x, y: s.left.y },
    right: { x: s.right.x, y: s.right.y },
  };
  const to = {
    left: nextPosition(s.left, "left", null),
    right: nextPosition(s.right, "right", s.hub ? HUB_SPEED * dtMs : null),
  };
  const velocity = (side: Side) => ({
    vx: (to[side].x - from[side].x) / dtMs,
    vy: (to[side].y - from[side].y) / dtMs,
  });
  const left: Mallet = { ...s.left, ...to.left, ...velocity("left") };
  const right: Mallet = { ...s.right, ...to.right, ...velocity("right") };

  if (s.pauseMs > 0) {
    return {
      ...s,
      left,
      right,
      pauseMs: Math.max(0, s.pauseMs - dtMs),
      events: [],
    };
  }

  let { x, y, vx, vy } = s.puck;
  const events = new Set<SoundName>();
  const travel = Math.max(
    Math.hypot(vx, vy) * dtMs,
    Math.hypot(to.left.x - from.left.x, to.left.y - from.left.y),
    Math.hypot(to.right.x - from.right.x, to.right.y - from.right.y),
  );
  const steps = Math.max(1, Math.ceil(travel / (PUCK_R * 0.5)));
  const h = dtMs / steps;

  for (let i = 1; i <= steps; i++) {
    x += vx * h;
    y += vy * h;

    for (const side of ["left", "right"] as const) {
      const m = side === "left" ? left : right;
      const mx = from[side].x + ((to[side].x - from[side].x) * i) / steps;
      const my = from[side].y + ((to[side].y - from[side].y) * i) / steps;
      const dx = x - mx;
      const dy = y - my;
      const distance = Math.hypot(dx, dy);
      if (distance >= MALLET_R + PUCK_R) continue;
      const nx = distance === 0 ? (side === "left" ? 1 : -1) : dx / distance;
      const ny = distance === 0 ? 0 : dy / distance;
      x = mx + nx * (MALLET_R + PUCK_R);
      y = my + ny * (MALLET_R + PUCK_R);
      const into = (vx - m.vx) * nx + (vy - m.vy) * ny;
      if (into < 0) {
        vx -= (1 + BOUNCE) * into * nx;
        vy -= (1 + BOUNCE) * into * ny;
        const speed = Math.hypot(vx, vy);
        if (speed > MAX_PUCK) {
          vx = (vx / speed) * MAX_PUCK;
          vy = (vy / speed) * MAX_PUCK;
        }
        events.add("bounce");
      }
    }

    if (y < PUCK_R) {
      y = PUCK_R;
      vy = Math.abs(vy);
      events.add("bounce");
    } else if (y > HOCKEY_WORLD.h - PUCK_R) {
      y = HOCKEY_WORLD.h - PUCK_R;
      vy = -Math.abs(vy);
      events.add("bounce");
    }

    const scorer: Side | null =
      x < -PUCK_R ? "right" : x > HOCKEY_WORLD.w + PUCK_R ? "left" : null;
    if (scorer) {
      const scores = { ...s.scores, [scorer]: s.scores[scorer] + 1 };
      const winner = scores[scorer] >= WIN_SCORE ? scorer : null;
      // The side that let the goal in serves: the puck waits on its half.
      const serveX = scorer === "right" ? MID - 20 : MID + 20;
      events.add("goal");
      return {
        ...s,
        left,
        right,
        scores,
        winner,
        puck: { x: serveX, y: CENTRE_Y, vx: 0, vy: 0 },
        pauseMs: GOAL_PAUSE_MS,
        events: [...events],
      };
    }
    if (!inMouth(y)) {
      if (x < PUCK_R) {
        x = PUCK_R;
        vx = Math.abs(vx);
        events.add("bounce");
      } else if (x > HOCKEY_WORLD.w - PUCK_R) {
        x = HOCKEY_WORLD.w - PUCK_R;
        vx = -Math.abs(vx);
        events.add("bounce");
      }
    }
  }

  const keep = FRICTION ** dtMs;
  const moved = Math.hypot(x - s.stillFrom.x, y - s.stillFrom.y) > STILL_MOVE;
  const stillMs = moved ? 0 : s.stillMs + dtMs;
  if (stillMs >= STILL_MS) {
    const serveX = x < MID ? MID - 20 : MID + 20;
    return {
      ...s,
      left,
      right,
      puck: { x: serveX, y: CENTRE_Y, vx: 0, vy: 0 },
      pauseMs: GOAL_PAUSE_MS,
      stillFrom: { x: serveX, y: CENTRE_Y },
      stillMs: 0,
      events: [...events],
    };
  }
  return {
    ...s,
    left,
    right,
    puck: { x, y, vx: vx * keep, vy: vy * keep },
    stillFrom: moved ? { x, y } : s.stillFrom,
    stillMs,
    events: [...events],
  };
}
