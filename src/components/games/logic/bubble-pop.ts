/**
 * Bubble Pop: bubbles float up for thirty seconds; tap them before they leave. Smaller
 * bubbles score more. Pure state: positions are percentages of the play area, so the
 * screen can be any size.
 */
export interface Bubble {
  id: number;
  /** Left edge, 0–100 % of the width. */
  x: number;
  /** Height above the bottom, % of the height. */
  y: number;
  /** Diameter, % of the play area's width. */
  size: number;
  /** Rise in % of the height per millisecond. */
  speed: number;
  hue: number;
}

export interface BubbleState {
  bubbles: Bubble[];
  score: number;
  elapsedMs: number;
  nextId: number;
}

export const BUBBLE_ROUND_MS = 30_000;
const SPAWN_EVERY_MS = 600;

export function newBubbleState(): BubbleState {
  return { bubbles: [], score: 0, elapsedMs: 0, nextId: 1 };
}

/** A new bubble at the bottom; `rng` decides where, how big and how fast. */
export function newBubble(id: number, rng: () => number): Bubble {
  const size = 8 + rng() * 12;
  return {
    id,
    x: rng() * (100 - size),
    y: -size,
    size,
    speed: 0.012 + rng() * 0.012,
    hue: Math.floor(rng() * 360),
  };
}

/** Moves time on: bubbles rise, new ones appear, and ones that floated off are gone. */
export function tick(
  state: BubbleState,
  dtMs: number,
  rng: () => number,
): BubbleState {
  const elapsedMs = state.elapsedMs + dtMs;
  const risen = state.bubbles
    .map((b) => ({ ...b, y: b.y + b.speed * dtMs }))
    .filter((b) => b.y < 105);
  const due =
    Math.floor(elapsedMs / SPAWN_EVERY_MS) -
    Math.floor(state.elapsedMs / SPAWN_EVERY_MS);
  let nextId = state.nextId;
  const born: Bubble[] = [];
  for (let i = 0; i < due; i++) born.push(newBubble(nextId++, rng));
  return { ...state, elapsedMs, bubbles: [...risen, ...born], nextId };
}

/** Pops a bubble for points (more for small ones); a bubble already gone scores nothing. */
export function pop(state: BubbleState, id: number): BubbleState {
  const bubble = state.bubbles.find((b) => b.id === id);
  if (!bubble) return state;
  return {
    ...state,
    score: state.score + Math.round(25 - bubble.size),
    bubbles: state.bubbles.filter((b) => b.id !== id),
  };
}
