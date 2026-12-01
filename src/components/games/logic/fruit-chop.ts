/**
 * Fruit Chop: for sixty seconds fruit is thrown up from below; swipe through it to chop
 * it. Three or more in one swipe earns a bonus, and a bomb costs points. Each finger is
 * its own blade, so two people (or two hands) can play at once on the wall. A miss costs
 * nothing. Pure state in game units (a 160 x 90 world); `events` lists the sounds the
 * last change made.
 */
import type { SoundName } from "@/lib/game-sound";
import { type Point, segmentHitsCircle } from "../engine/geometry";

export const FRUIT_WORLD = { w: 160, h: 90 } as const;
export const FRUIT_ROUND_MS = 60_000;
/** What slicing a bomb costs. */
export const BOMB_PENALTY = 10;
/** How many kinds of fruit the screen can draw. */
export const FRUIT_KINDS = 6;
/** Fewest cuts in one swipe that earn a bonus (of one point per cut). */
const COMBO_MIN = 3;
/** Game units per ms a finger must move to cut: a resting finger cuts nothing. */
const MIN_CUT_SPEED = 0.05;
/** Units per ms², tuned so fruit hangs in the air for about two seconds. */
const GRAVITY = 0.00009;
/** No bombs until the player has had a few seconds to get going. */
const BOMBS_FROM_MS = 5000;
const FIRST_WAVE_MS = 800;
const FLASH_MS = 500;

export interface Fruit {
  id: number;
  /** Which fruit to draw, 0 to FRUIT_KINDS - 1. */
  kind: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  bomb: boolean;
  angle: number;
  spin: number;
}

/** Half a chopped fruit, falling away; for show only. */
export interface Piece {
  id: number;
  kind: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Which half: the left (-1) or the right (1). */
  side: -1 | 1;
  angle: number;
  spin: number;
}

export interface FruitState {
  fruits: Fruit[];
  pieces: Piece[];
  score: number;
  elapsedMs: number;
  nextId: number;
  sinceWaveMs: number;
  /** Cuts so far in each finger's current swipe, by pointer id. */
  strokes: Record<number, number>;
  /** The last bonus, for the screen to show for a moment. */
  combo: { count: number; atMs: number } | null;
  /** Counts down after a bomb, for a flash. */
  flashMs: number;
  events: SoundName[];
}

export function newFruitState(): FruitState {
  return {
    fruits: [],
    pieces: [],
    score: 0,
    elapsedMs: 0,
    nextId: 1,
    sinceWaveMs: FRUIT_ROUND_MS,
    strokes: {},
    combo: null,
    flashMs: 0,
    events: [],
  };
}

function progress(elapsedMs: number): number {
  return Math.min(1, elapsedMs / FRUIT_ROUND_MS);
}

/** Time between throws: 1.7 s at the start, 1 s by the end. */
function waveEveryMs(elapsedMs: number): number {
  return 1700 - 700 * progress(elapsedMs);
}

/** One to four things thrown together, more as the round goes on. */
function waveSize(elapsedMs: number, rng: () => number): number {
  return Math.min(
    4,
    1 + Math.floor(progress(elapsedMs) * 3) + (rng() < 0.3 ? 1 : 0),
  );
}

function launch(id: number, bomb: boolean, rng: () => number): Fruit {
  const r = bomb ? 6 : 6 + rng() * 2;
  const x = 20 + rng() * (FRUIT_WORLD.w - 40);
  return {
    id,
    kind: Math.floor(rng() * FRUIT_KINDS) % FRUIT_KINDS,
    x,
    y: FRUIT_WORLD.h + r,
    // Drift toward the middle, so nothing is thrown off the side.
    vx: (FRUIT_WORLD.w / 2 - x) * 0.0004 + (rng() - 0.5) * 0.02,
    vy: -(0.105 + rng() * 0.02),
    r,
    bomb,
    angle: rng() * Math.PI * 2,
    spin: (rng() - 0.5) * 0.008,
  };
}

/** Moves time on: things fly and fall, and new ones are thrown until the round ends. */
export function tick(
  state: FruitState,
  dtMs: number,
  rng: () => number,
): FruitState {
  const elapsedMs = Math.min(FRUIT_ROUND_MS, state.elapsedMs + dtMs);
  const fly = <T extends Fruit | Piece>(f: T): T => ({
    ...f,
    x: f.x + f.vx * dtMs,
    y: f.y + f.vy * dtMs + 0.5 * GRAVITY * dtMs * dtMs,
    vy: f.vy + GRAVITY * dtMs,
    angle: f.angle + f.spin * dtMs,
  });
  const fruits = state.fruits
    .map(fly)
    .filter((f) => !(f.vy > 0 && f.y > FRUIT_WORLD.h + f.r + 2));
  const pieces = state.pieces.map(fly).filter((p) => p.y < FRUIT_WORLD.h + 20);

  let nextId = state.nextId;
  let sinceWaveMs = state.sinceWaveMs + dtMs;
  const roundOn = elapsedMs < FRUIT_ROUND_MS;
  const firstWaveDue =
    state.elapsedMs < FIRST_WAVE_MS && elapsedMs >= FIRST_WAVE_MS;
  if (
    roundOn &&
    elapsedMs >= FIRST_WAVE_MS &&
    (firstWaveDue || sinceWaveMs >= waveEveryMs(elapsedMs))
  ) {
    sinceWaveMs = 0;
    const size = waveSize(elapsedMs, rng);
    const bombAt =
      elapsedMs >= BOMBS_FROM_MS && rng() < 0.25 * (0.5 + progress(elapsedMs))
        ? Math.floor(rng() * size)
        : -1;
    for (let i = 0; i < size; i++) {
      fruits.push(launch(nextId++, i === bombAt, rng));
    }
  }

  return {
    ...state,
    fruits,
    pieces,
    elapsedMs,
    nextId,
    sinceWaveMs,
    flashMs: Math.max(0, state.flashMs - dtMs),
    events: [],
  };
}

/**
 * One stretch of a finger's swipe, from `a` to `b` over `durationMs`: chops every fruit
 * it passes over (the whole segment counts, so a fast swipe misses nothing), and a bomb
 * costs points. Too slow a move cuts nothing.
 */
export function slice(
  state: FruitState,
  a: Point,
  b: Point,
  durationMs: number,
  finger: number,
): FruitState {
  const speed = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, durationMs);
  if (speed < MIN_CUT_SPEED) return { ...state, events: [] };

  const hit = state.fruits.filter((f) =>
    segmentHitsCircle(a, b, { x: f.x, y: f.y }, f.r),
  );
  if (hit.length === 0) return { ...state, events: [] };

  const events: SoundName[] = [];
  let score = state.score;
  let cuts = 0;
  let nextId = state.nextId;
  let flashMs = state.flashMs;
  const pieces = [...state.pieces];
  for (const f of hit) {
    if (f.bomb) {
      score = Math.max(0, score - BOMB_PENALTY);
      flashMs = FLASH_MS;
      events.push("bomb");
      continue;
    }
    score += 1;
    cuts += 1;
    for (const side of [-1, 1] as const) {
      pieces.push({
        id: nextId++,
        kind: f.kind,
        x: f.x + side * f.r * 0.3,
        y: f.y,
        vx: f.vx + side * 0.03,
        vy: Math.min(f.vy, 0) * 0.5 - 0.02,
        r: f.r,
        side,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        spin: side * 0.004,
      });
    }
  }
  if (cuts > 0) events.unshift("slice");
  const hitIds = new Set(hit.map((f) => f.id));
  return {
    ...state,
    fruits: state.fruits.filter((f) => !hitIds.has(f.id)),
    pieces,
    score,
    nextId,
    flashMs,
    strokes: {
      ...state.strokes,
      [finger]: (state.strokes[finger] ?? 0) + cuts,
    },
    events: [...new Set(events)],
  };
}

/** A finger lifted: its swipe is over, and three or more cuts in it earn a bonus. */
export function endStroke(state: FruitState, finger: number): FruitState {
  const cuts = state.strokes[finger] ?? 0;
  const { [finger]: _done, ...strokes } = state.strokes;
  if (cuts < COMBO_MIN) return { ...state, strokes, events: [] };
  return {
    ...state,
    strokes,
    score: state.score + cuts,
    combo: { count: cuts, atMs: state.elapsedMs },
    events: ["bonus"],
  };
}
