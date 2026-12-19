/**
 * Rainbow Bridge: a hero walks along a path full of gaps. Each gap belongs to one of the
 * kids playing, taking turns, and its rainbow plank stays up only while that kid holds
 * their colour pad. Holding drains the pad's rainbow juice and letting go refills it, so
 * nobody can just hold on forever: the kids watch whose gap is coming and hand the
 * holding on, shouting "Now! Your turn!". A fall costs one of 3 team hearts and the hero
 * tries that gap again. The walk speeds up the longer the team keeps going.
 */
import type { SoundName } from "@/lib/game-sound";
import type { HeroSlot } from "./tag-team-dash";

export const BRIDGE_WORLD = { w: 160, h: 90 } as const;
/** Where the hero stands on screen, and where the path's top edge is. */
export const BRIDGE_HERO_SCREEN_X = 40;
export const BRIDGE_GROUND_Y = 62;
/** A full pad: how long it can hold a plank up. */
export const BRIDGE_JUICE_MS = 3000;
/** How long a fall lasts before the heart is lost and the hero is put back. */
export const BRIDGE_FALL_MS = 900;
/** How long the hero waits before the next try, so the kids can get ready. */
export const BRIDGE_READY_MS = 1200;

export interface BridgeSegment {
  id: number;
  x0: number;
  x1: number;
  kind: "ground" | "gap";
  /** For a gap: whose plank it is, as an index into `players`. */
  owner: number;
}

export interface BridgePop {
  id: number;
  x: number;
  y: number;
  text: string;
  ageMs: number;
}

export interface BridgeState {
  players: HeroSlot[];
  /** Per player: is their pad held now. */
  held: boolean[];
  /** Per player: rainbow juice left, in ms of holding. */
  juice: number[];
  hearts: number;
  /** The hero's position along the path, in world units. */
  heroX: number;
  /** Time into the current fall; 0 when not falling. */
  fallMs: number;
  /** Time left standing still before the next try. */
  readyMs: number;
  segments: BridgeSegment[];
  /** Where the generated path ends so far. */
  courseEnd: number;
  gapCount: number;
  nextSegId: number;
  /** Ids of the gaps already crossed. */
  crossedIds: number[];
  crossed: number;
  streak: number;
  score: number;
  elapsedMs: number;
  pops: BridgePop[];
  nextPopId: number;
  over: boolean;
  events: SoundName[];
}

const REFILL_PER_MS = 0.6;
const RAMP_MS = 120_000;
const POP_MS = 800;
/** How far ahead of the hero the path is generated, and how far behind it is kept. */
const AHEAD = 200;
const BEHIND = 80;

export function newBridgeState(opts?: { players?: HeroSlot[] }): BridgeState {
  const picked = [...new Set(opts?.players ?? [])].sort(
    (a, b) => a - b,
  ) as HeroSlot[];
  const players: HeroSlot[] = picked.length > 0 ? picked : [0];
  return {
    players,
    held: players.map(() => false),
    juice: players.map(() => BRIDGE_JUICE_MS),
    hearts: 3,
    heroX: 0,
    fallMs: 0,
    readyMs: 0,
    segments: [{ id: 1, x0: -60, x1: 60, kind: "ground", owner: 0 }],
    courseEnd: 60,
    gapCount: 0,
    nextSegId: 2,
    crossedIds: [],
    crossed: 0,
    streak: 0,
    score: 0,
    elapsedMs: 0,
    pops: [],
    nextPopId: 1,
    over: false,
    events: [],
  };
}

/** True while gap `gap`'s plank is up: its owner holds their pad and has juice left. */
export function plankUp(state: BridgeState, gap: BridgeSegment): boolean {
  return (
    gap.kind === "gap" &&
    (state.held[gap.owner] ?? false) &&
    (state.juice[gap.owner] ?? 0) > 0
  );
}

/** Player `index` (into `players`) presses or lets go of their pad. */
export function holdPad(
  state: BridgeState,
  index: number,
  down: boolean,
): BridgeState {
  if (state.over || index < 0 || index >= state.players.length) {
    return { ...state, events: [] };
  }
  if (state.held[index] === down) return { ...state, events: [] };
  return {
    ...state,
    held: state.held.map((h, i) => (i === index ? down : h)),
    events: [],
  };
}

function ramp(elapsedMs: number): number {
  return Math.min(1, elapsedMs / RAMP_MS);
}

/** Walking speed in world units per second. */
function walkSpeed(elapsedMs: number): number {
  return 12 + 10 * ramp(elapsedMs);
}

/** Adds ground and gaps until the path reaches `until`. */
function extendCourse(
  state: BridgeState,
  until: number,
  rng: () => number,
): Pick<BridgeState, "segments" | "courseEnd" | "gapCount" | "nextSegId"> {
  const segments = [...state.segments];
  let { courseEnd, gapCount, nextSegId } = state;
  const r = ramp(state.elapsedMs);
  while (courseEnd < until) {
    const gapLen = 10 + rng() * 5 + r * 5;
    segments.push({
      id: nextSegId++,
      x0: courseEnd,
      x1: courseEnd + gapLen,
      kind: "gap",
      owner: gapCount % state.players.length,
    });
    gapCount++;
    courseEnd += gapLen;
    const groundLen = 24 - r * 12 + rng() * 8;
    segments.push({
      id: nextSegId++,
      x0: courseEnd,
      x1: courseEnd + groundLen,
      kind: "ground",
      owner: 0,
    });
    courseEnd += groundLen;
  }
  return { segments, courseEnd, gapCount, nextSegId };
}

/** Moves the walk on by `dtMs`: pads drain or refill, the hero walks, crosses or falls. */
export function tickBridge(
  state: BridgeState,
  dtMs: number,
  rng: () => number = Math.random,
): BridgeState {
  if (state.over || dtMs <= 0) return { ...state, events: [] };
  const events: SoundName[] = [];
  const elapsedMs = state.elapsedMs + dtMs;

  const juice = state.juice.map((j, i) =>
    state.held[i]
      ? Math.max(0, j - dtMs)
      : Math.min(BRIDGE_JUICE_MS, j + dtMs * REFILL_PER_MS),
  );
  const padState = { ...state, juice };

  let { heroX, fallMs, readyMs, hearts, crossed, streak, score, nextPopId } =
    state;
  let crossedIds = state.crossedIds;
  const pops = state.pops
    .map((p) => ({ ...p, ageMs: p.ageMs + dtMs, y: p.y - dtMs * 0.006 }))
    .filter((p) => p.ageMs < POP_MS);

  if (fallMs > 0) {
    fallMs += dtMs;
    if (fallMs >= BRIDGE_FALL_MS) {
      hearts -= 1;
      fallMs = 0;
      events.push("lose");
      const gap = state.segments.find(
        (g) => g.kind === "gap" && g.x0 <= heroX && heroX <= g.x1,
      );
      heroX = (gap?.x0 ?? heroX) - 6;
      readyMs = BRIDGE_READY_MS;
      for (let i = 0; i < juice.length; i++) {
        juice[i] = BRIDGE_JUICE_MS;
      }
    }
  } else if (readyMs > 0) {
    readyMs = Math.max(0, readyMs - dtMs);
  } else {
    heroX += (walkSpeed(state.elapsedMs) * dtMs) / 1000;
    for (const g of state.segments) {
      if (g.kind !== "gap") continue;
      if (g.x0 < heroX && heroX < g.x1 && !plankUp(padState, g)) {
        fallMs = 1;
        streak = 0;
        events.push("bonk");
        break;
      }
      if (heroX >= g.x1 && !crossedIds.includes(g.id)) {
        crossedIds = [...crossedIds, g.id];
        crossed += 1;
        streak += 1;
        score += 10;
        const bonus = streak % 5 === 0;
        if (bonus) score += 25;
        pops.push({
          id: nextPopId++,
          x: BRIDGE_HERO_SCREEN_X,
          y: BRIDGE_GROUND_Y - 20,
          text: bonus ? "STREAK +35" : "+10",
          ageMs: 0,
        });
        events.push(bonus ? "bonus" : "pop");
      }
    }
  }

  const extended = extendCourse({ ...state, elapsedMs }, heroX + AHEAD, rng);
  const segments = extended.segments.filter((g) => g.x1 >= heroX - BEHIND);
  crossedIds = crossedIds.filter((id) => segments.some((g) => g.id === id));

  return {
    ...state,
    ...extended,
    segments,
    juice,
    hearts,
    heroX,
    fallMs,
    readyMs,
    crossedIds,
    crossed,
    streak,
    score,
    elapsedMs,
    pops,
    nextPopId,
    over: hearts <= 0,
    events,
  };
}
