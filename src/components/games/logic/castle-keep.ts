/**
 * Castle Keep: 1 to 3 kids stand side by side at the wall, each guarding their own lane
 * of the castle wall from goofy invaders that walk down from the top. A tap knocks an
 * invader out, and anyone may tap in a sibling's lane to help. Every lane's wall has
 * 3 bricks; if any one lane's wall falls, the whole team loses, so the kids call for
 * help when their side gets busy. Now and then a power gem floats in: grabbing it fires
 * a power for everyone (Blitz knocks out every invader, Shield keeps all walls safe for
 * a while, Slow makes the invaders crawl). It gets faster the longer the team holds out.
 */
import type { SoundName } from "@/lib/game-sound";
import type { HeroSlot } from "./tag-team-dash";

export const KEEP_WORLD = { w: 160, h: 90 } as const;
/** Where the castle wall's top edge is; an invader that reaches it hits the wall. */
export const KEEP_WALL_Y = 70;
export const KEEP_WALL_HP = 3;
/** How far from an invader a tap still knocks it out (kids' fingers are big). */
export const KEEP_TAP_RADIUS = 10;
/** How long an un-grabbed power gem floats before it fades. */
export const KEEP_GEM_MS = 5000;
/** How long Shield or Slow lasts. */
export const KEEP_POWER_MS = 6000;

export type KeepPower = "blitz" | "shield" | "slow";

export interface KeepInvader {
  id: number;
  /** Index into `lanes`, not a hero slot. */
  lane: number;
  x: number;
  y: number;
  /** World units per second. */
  speed: number;
}

export interface KeepGem {
  id: number;
  kind: KeepPower;
  x: number;
  y: number;
  ageMs: number;
}

export interface KeepPop {
  id: number;
  x: number;
  y: number;
  text: string;
  ageMs: number;
}

export interface KeepState {
  /** The hero guarding each lane, left to right. */
  lanes: HeroSlot[];
  wallHp: number[];
  /** Per lane: time left of the "ouch" shake after a hit. */
  hitMs: number[];
  /** Per lane: time left of the hero's cheer after a knock-out. */
  cheerMs: number[];
  invaders: KeepInvader[];
  gem: KeepGem | null;
  powerKind: KeepPower | null;
  powerMs: number;
  score: number;
  elapsedMs: number;
  /** Per lane: time until its next invader. */
  nextSpawnIn: number[];
  nextGemIn: number;
  nextGemKind: number;
  nextId: number;
  pops: KeepPop[];
  over: boolean;
  events: SoundName[];
}

const GEM_RADIUS = 8;
const POP_MS = 700;
const HIT_MS = 600;
const CHEER_MS = 400;
const SLOW_FACTOR = 0.35;
const RAMP_MS = 120_000;
const GEM_KINDS: KeepPower[] = ["blitz", "shield", "slow"];

/** The picked kids, left to right in slot order; a lone kid guards one wide lane. */
export function newKeepState(opts?: { players?: HeroSlot[] }): KeepState {
  const picked = [...new Set(opts?.players ?? [])].sort(
    (a, b) => a - b,
  ) as HeroSlot[];
  const lanes: HeroSlot[] = picked.length > 0 ? picked : [0];
  return {
    lanes,
    wallHp: lanes.map(() => KEEP_WALL_HP),
    hitMs: lanes.map(() => 0),
    cheerMs: lanes.map(() => 0),
    invaders: [],
    gem: null,
    powerKind: null,
    powerMs: 0,
    score: 0,
    elapsedMs: 0,
    // Stagger the first invaders so the lanes don't march in step.
    nextSpawnIn: lanes.map((_, i) => 900 + i * 450),
    nextGemIn: 12_000,
    nextGemKind: 0,
    nextId: 1,
    pops: [],
    over: false,
    events: [],
  };
}

/** The left and right edges of lane `lane` (an index into `lanes`). */
export function laneBounds(
  state: KeepState,
  lane: number,
): { x0: number; x1: number } {
  const w = KEEP_WORLD.w / state.lanes.length;
  return { x0: lane * w, x1: (lane + 1) * w };
}

function ramp(elapsedMs: number): number {
  return Math.min(1, elapsedMs / RAMP_MS);
}

function invaderSpeed(elapsedMs: number, rng: () => number): number {
  return 7 + 9 * ramp(elapsedMs) + rng() * 2;
}

function spawnGapMs(elapsedMs: number, rng: () => number): number {
  return (2300 - 1500 * ramp(elapsedMs)) * (0.8 + 0.4 * rng());
}

/** A tap at (x, y): grabs the power gem if it is there, else knocks out the nearest invader in reach. */
export function tapKeep(state: KeepState, x: number, y: number): KeepState {
  if (state.over) return { ...state, events: [] };
  const gem = state.gem;
  if (gem && Math.hypot(gem.x - x, gem.y - y) <= GEM_RADIUS) {
    return grabGem(state, gem);
  }
  let best: KeepInvader | null = null;
  let bestDist = KEEP_TAP_RADIUS;
  for (const v of state.invaders) {
    const d = Math.hypot(v.x - x, v.y - y);
    if (d <= bestDist) {
      best = v;
      bestDist = d;
    }
  }
  if (!best) return { ...state, events: [] };
  const hit = best;
  return {
    ...state,
    invaders: state.invaders.filter((v) => v.id !== hit.id),
    score: state.score + 10,
    cheerMs: state.cheerMs.map((c, i) => (i === hit.lane ? CHEER_MS : c)),
    pops: [
      ...state.pops,
      { id: state.nextId, x: hit.x, y: hit.y - 6, text: "+10", ageMs: 0 },
    ],
    nextId: state.nextId + 1,
    events: ["pop"],
  };
}

function grabGem(state: KeepState, gem: KeepGem): KeepState {
  const pops: KeepPop[] = [
    ...state.pops,
    {
      id: state.nextId,
      x: gem.x,
      y: gem.y - 8,
      text:
        gem.kind === "blitz"
          ? "BLITZ!"
          : gem.kind === "shield"
            ? "SHIELD!"
            : "SLOW!",
      ageMs: 0,
    },
  ];
  if (gem.kind === "blitz") {
    return {
      ...state,
      gem: null,
      invaders: [],
      score: state.score + 25 + 10 * state.invaders.length,
      cheerMs: state.cheerMs.map(() => CHEER_MS),
      pops,
      nextId: state.nextId + 1,
      events: ["bonus"],
    };
  }
  return {
    ...state,
    gem: null,
    powerKind: gem.kind,
    powerMs: KEEP_POWER_MS,
    score: state.score + 25,
    pops,
    nextId: state.nextId + 1,
    events: ["bonus"],
  };
}

/** Moves the game on by `dtMs`: invaders walk, hit the wall, new ones and gems appear. */
export function tickKeep(
  state: KeepState,
  dtMs: number,
  rng: () => number = Math.random,
): KeepState {
  if (state.over || dtMs <= 0) return { ...state, events: [] };
  const events: SoundName[] = [];
  const elapsedMs = state.elapsedMs + dtMs;
  let nextId = state.nextId;

  const powerMs = Math.max(0, state.powerMs - dtMs);
  const powerKind = powerMs > 0 ? state.powerKind : null;
  const speedFactor = state.powerKind === "slow" ? SLOW_FACTOR : 1;

  const wallHp = [...state.wallHp];
  const hitMs = state.hitMs.map((m) => Math.max(0, m - dtMs));
  const cheerMs = state.cheerMs.map((m) => Math.max(0, m - dtMs));
  const invaders: KeepInvader[] = [];
  for (const v of state.invaders) {
    const y = v.y + (v.speed * speedFactor * dtMs) / 1000;
    if (y < KEEP_WALL_Y) {
      invaders.push({ ...v, y });
      continue;
    }
    if (state.powerKind === "shield") {
      events.push("bonk");
      continue;
    }
    wallHp[v.lane] = Math.max(0, wallHp[v.lane] - 1);
    hitMs[v.lane] = HIT_MS;
    events.push("brick");
  }

  const nextSpawnIn = state.nextSpawnIn.map((m) => m - dtMs);
  for (let lane = 0; lane < state.lanes.length; lane++) {
    if (nextSpawnIn[lane] > 0) continue;
    const { x0, x1 } = laneBounds(state, lane);
    invaders.push({
      id: nextId++,
      lane,
      x: x0 + 7 + rng() * (x1 - x0 - 14),
      y: -4,
      speed: invaderSpeed(elapsedMs, rng),
    });
    nextSpawnIn[lane] = spawnGapMs(elapsedMs, rng);
  }

  let gem = state.gem ? { ...state.gem, ageMs: state.gem.ageMs + dtMs } : null;
  if (gem && gem.ageMs >= KEEP_GEM_MS) gem = null;
  let nextGemIn = state.nextGemIn - dtMs;
  let nextGemKind = state.nextGemKind;
  if (!gem && nextGemIn <= 0) {
    gem = {
      id: nextId++,
      kind: GEM_KINDS[nextGemKind % GEM_KINDS.length],
      x: 30 + rng() * 100,
      y: 18 + rng() * 22,
      ageMs: 0,
    };
    nextGemKind++;
    nextGemIn = 12_000 + rng() * 6000;
  }

  const pops = state.pops
    .map((p) => ({ ...p, ageMs: p.ageMs + dtMs, y: p.y - dtMs * 0.006 }))
    .filter((p) => p.ageMs < POP_MS);

  const over = wallHp.some((hp) => hp <= 0);
  if (over) events.push("lose");

  return {
    ...state,
    wallHp,
    hitMs,
    cheerMs,
    invaders,
    gem,
    powerKind,
    powerMs,
    elapsedMs,
    nextSpawnIn,
    nextGemIn,
    nextGemKind,
    nextId,
    pops,
    over,
    events,
  };
}
