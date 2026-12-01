/**
 * Mole Bop: for thirty seconds moles pop out of nine holes; tap one before it ducks
 * back down. A golden mole is worth three. A miss costs nothing, so the youngest can
 * play. Moles come faster and stay up for less time as the round goes on. Pure state:
 * `events` lists the sounds the last change made, for the screen to play.
 */
import type { SoundName } from "@/lib/game-sound";

export const HOLES = 9;
export const MOLE_ROUND_MS = 30_000;
/** One mole in eight or so is golden. */
const GOLDEN_CHANCE = 0.12;
/** How long "+1" shows where a mole was bopped. */
export const HIT_SHOW_MS = 400;

export interface Mole {
  id: number;
  /** 0–8, left to right and top to bottom. */
  hole: number;
  golden: boolean;
  /** How long it has been up. */
  upMs: number;
  /** How long it stays up before ducking. */
  stayMs: number;
}

/** A bop, shown for a moment where it happened. */
export interface Hit {
  id: number;
  hole: number;
  points: number;
  atMs: number;
}

export interface MoleState {
  moles: Mole[];
  hits: Hit[];
  score: number;
  elapsedMs: number;
  nextId: number;
  sinceSpawnMs: number;
  events: SoundName[];
}

export function newMoleState(): MoleState {
  return {
    moles: [],
    hits: [],
    score: 0,
    elapsedMs: 0,
    nextId: 1,
    sinceSpawnMs: 0,
    events: [],
  };
}

/** How far into the round, from 0 to 1. */
function progress(elapsedMs: number): number {
  return Math.min(1, elapsedMs / MOLE_ROUND_MS);
}

/** Time between moles: 900 ms at the start, 450 ms by the end. */
export function spawnEveryMs(elapsedMs: number): number {
  return 900 - 450 * progress(elapsedMs);
}

/** How long a mole stays up: 1.4 s at the start, 0.7 s by the end. */
export function stayForMs(elapsedMs: number): number {
  return 1400 - 700 * progress(elapsedMs);
}

/** Moves time on: moles age and duck, and new ones pop up in free holes. */
export function tick(
  state: MoleState,
  dtMs: number,
  rng: () => number,
): MoleState {
  const elapsedMs = Math.min(MOLE_ROUND_MS, state.elapsedMs + dtMs);
  if (elapsedMs >= MOLE_ROUND_MS) {
    return { ...state, elapsedMs, moles: [], hits: [], events: [] };
  }
  const hits = state.hits.filter((h) => elapsedMs - h.atMs < HIT_SHOW_MS);
  const moles = state.moles
    .map((m) => ({ ...m, upMs: m.upMs + dtMs }))
    .filter((m) => m.upMs < m.stayMs);
  let sinceSpawnMs = state.sinceSpawnMs + dtMs;
  let nextId = state.nextId;
  const every = spawnEveryMs(elapsedMs);
  while (sinceSpawnMs >= every) {
    sinceSpawnMs -= every;
    const taken = new Set(moles.map((m) => m.hole));
    const free = Array.from({ length: HOLES }, (_, i) => i).filter(
      (hole) => !taken.has(hole),
    );
    if (free.length === 0) continue;
    moles.push({
      id: nextId++,
      hole: free[Math.floor(rng() * free.length)],
      golden: rng() < GOLDEN_CHANCE,
      upMs: 0,
      stayMs: stayForMs(elapsedMs),
    });
  }
  return {
    ...state,
    elapsedMs,
    moles,
    hits,
    nextId,
    sinceSpawnMs,
    events: [],
  };
}

/** Taps a hole: its mole, if one is up, is bopped for points. */
export function bop(state: MoleState, hole: number): MoleState {
  const mole = state.moles.find((m) => m.hole === hole);
  if (!mole) return { ...state, events: [] };
  const points = mole.golden ? 3 : 1;
  return {
    ...state,
    score: state.score + points,
    moles: state.moles.filter((m) => m.id !== mole.id),
    hits: [...state.hits, { id: mole.id, hole, points, atMs: state.elapsedMs }],
    events: [mole.golden ? "bonus" : "bonk"],
  };
}
