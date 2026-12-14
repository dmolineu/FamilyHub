/**
 * Tag-Team Dash: a side-scrolling relay runner where the three kid heroes share three
 * team hearts. Tap to jump (and double-jump mid-air), or tap TAG / grab a floating
 * High-Five badge to swap in the next hero with their signature 3.2-second burst power:
 *   - Slot 0 ("blitz"): sports speed surge that smashes obstacles into +25 bonus points;
 *   - Slot 1 ("magnet"): rainbow acrobat double-flip boost + magnet pulling stars in;
 *   - Slot 2 ("shield"): rugged dino-rover armor that crushes obstacles and leaves 1 shield.
 * Every swap also makes the new hero invincible for 5 seconds, longer than the burst, so a
 * kid who tags in front of an obstacle is never punished for the swap itself.
 * When 2 or 3 kids take turns, swaps cycle only through those kids and every swap is a
 * hand-off: the run freezes for 3 seconds so the next kid can step up, then waits for Go.
 * A kid playing alone keeps the instant swaps through all three heroes.
 * Easy mode runs slower with wider gaps and scores half, so younger kids enjoy long runs
 * while older kids compete on Normal for top leaderboard records.
 */
import type { SoundName } from "@/lib/game-sound";

export const DASH_WORLD = { w: 160, h: 90 } as const;
export const DASH_GROUND_Y = 74;
export const DASH_RUNNER_X = 32;
export const DASH_TAG_COOLDOWN_MS = 4000;
export const DASH_BURST_MS = 3200;
export const DASH_HURT_MS = 950;
/** How long a freshly swapped-in hero runs through obstacles without losing a heart. */
export const DASH_SWAP_INVINCIBLE_MS = 5000;
/** How long a hand-off freezes the run before the Go button works. */
export const DASH_HANDOFF_PAUSE_MS = 3000;

export type HeroSlot = 0 | 1 | 2;
export type BurstKind = "blitz" | "magnet" | "shield";

export interface DashObstacle {
  id: number;
  x: number;
  w: number;
  h: number;
  /** 0 = hurdle, 1 = crate/cone, 2 = canyon boulder. */
  kind: 0 | 1 | 2;
}

export interface DashItem {
  id: number;
  x: number;
  y: number;
  kind: "star" | "themed" | "highfive";
  slot: HeroSlot;
}

export interface DashPop {
  id: number;
  x: number;
  y: number;
  text: string;
  ageMs: number;
}

export interface DashState {
  easy: boolean;
  activeSlot: HeroSlot;
  hearts: number;
  y: number;
  vy: number;
  jumpsUsed: number;
  burstKind: BurstKind | null;
  burstMs: number;
  shieldArmed: boolean;
  tagCooldownMs: number;
  hurtMs: number;
  /** Time left after a hero swap during which obstacles pass through harmlessly. */
  invincibleMs: number;
  /** Hero slots a swap cycles through, in order. */
  rotation: HeroSlot[];
  /** True when 2+ kids take turns, so each swap is a paused hand-off. */
  pauseOnSwap: boolean;
  /** True while the run is frozen for a hand-off, until the next kid taps Go. */
  awaitingGo: boolean;
  /** Time left before Go works during a hand-off. */
  handoffMs: number;
  distance: number;
  nextDistancePointAt: number;
  rawScore: number;
  elapsedMs: number;
  stage: 0 | 1 | 2;
  obstacles: DashObstacle[];
  items: DashItem[];
  pops: DashPop[];
  nextObstacleIn: number;
  nextItemIn: number;
  nextId: number;
  over: boolean;
  events: SoundName[];
}

const GRAVITY = 0.00028;
const MAGNET_RADIUS = 44;
const POP_LIFE_MS = 700;

export function burstForSlot(slot: HeroSlot): BurstKind {
  if (slot === 0) return "blitz";
  if (slot === 1) return "magnet";
  return "shield";
}

/**
 * The heroes a run swaps through: the picked kids in slot order when 2+ take turns,
 * otherwise all three heroes (a solo kid still gets every power).
 */
export function dashRotation(players: HeroSlot[]): HeroSlot[] {
  const picked = [...new Set(players)].sort((a, b) => a - b) as HeroSlot[];
  return picked.length >= 2 ? picked : [0, 1, 2];
}

export function newDashState(opts?: {
  startSlot?: HeroSlot;
  easy?: boolean;
  /** The kids taking turns; 2+ makes every swap a paused hand-off between them. */
  players?: HeroSlot[];
}): DashState {
  const easy = opts?.easy ?? false;
  const startSlot = opts?.startSlot ?? 0;
  const rotation = dashRotation(opts?.players ?? []);
  const teamTurns = new Set(opts?.players ?? []).size >= 2;
  return {
    easy,
    activeSlot: rotation.includes(startSlot) ? startSlot : rotation[0],
    hearts: 3,
    y: DASH_GROUND_Y,
    vy: 0,
    jumpsUsed: 0,
    burstKind: null,
    burstMs: 0,
    shieldArmed: false,
    tagCooldownMs: 0,
    hurtMs: 0,
    invincibleMs: 0,
    rotation,
    pauseOnSwap: teamTurns,
    awaitingGo: false,
    handoffMs: 0,
    distance: 0,
    nextDistancePointAt: 12,
    rawScore: 0,
    elapsedMs: 0,
    stage: 0,
    obstacles: [],
    items: [],
    pops: [],
    nextObstacleIn: easy ? 52 : 42,
    nextItemIn: 20,
    nextId: 1,
    over: false,
    events: [],
  };
}

/** The score reported to the family leaderboard: Easy scores half (rounded up). */
export function dashFinalScore(state: DashState): number {
  if (state.rawScore <= 0) return 0;
  return state.easy ? Math.ceil(state.rawScore / 2) : state.rawScore;
}

/** Tap or Space/Up: jump from the ground, or double-jump once in mid-air. */
export function jumpDash(state: DashState): DashState {
  if (state.over || state.awaitingGo || state.jumpsUsed >= 2) {
    return { ...state, events: [] };
  }
  const first = state.jumpsUsed === 0 && state.y >= DASH_GROUND_Y - 2;
  const magnetBoost = state.burstKind === "magnet" ? -0.012 : 0;
  const baseVy = first
    ? (state.easy ? -0.125 : -0.118) + magnetBoost
    : -0.106 + magnetBoost;
  return {
    ...state,
    vy: baseVy,
    jumpsUsed: first ? 1 : 2,
    events: ["bounce"],
  };
}

/** The hero the next swap brings in: the next kid in the rotation, wrapping around. */
export function nextDashSlot(state: DashState): HeroSlot {
  const { rotation, activeSlot } = state;
  const at = rotation.indexOf(activeSlot);
  return rotation[(at + 1) % rotation.length];
}

/** Go: ends a hand-off pause once its 3 seconds are up; does nothing before that. */
export function resumeDash(state: DashState): DashState {
  if (!state.awaitingGo || state.handoffMs > 0) {
    return { ...state, events: [] };
  }
  return { ...state, awaitingGo: false, events: [] };
}

function applyTag(state: DashState, freeFromToken: boolean): DashState {
  const nextSlot = nextDashSlot(state);
  const kind = burstForSlot(nextSlot);
  return {
    ...state,
    activeSlot: nextSlot,
    awaitingGo: state.pauseOnSwap,
    handoffMs: state.pauseOnSwap ? DASH_HANDOFF_PAUSE_MS : 0,
    burstKind: kind,
    burstMs: DASH_BURST_MS,
    shieldArmed: kind === "shield" ? true : state.shieldArmed,
    tagCooldownMs: freeFromToken ? state.tagCooldownMs : DASH_TAG_COOLDOWN_MS,
    invincibleMs: DASH_SWAP_INVINCIBLE_MS,
    pops: [
      ...state.pops,
      {
        id: state.nextId,
        x: DASH_RUNNER_X,
        y: state.y - 18,
        text:
          kind === "blitz"
            ? "BLITZ!"
            : kind === "magnet"
              ? "RAINBOW!"
              : "SHIELD!",
        ageMs: 0,
      },
    ],
    nextId: state.nextId + 1,
    events: ["bonus"],
  };
}

/** Swaps in the next sibling and triggers their signature burst when TAG is ready. */
export function tagDash(state: DashState): DashState {
  if (state.over || state.awaitingGo || state.tagCooldownMs > 0) {
    return { ...state, events: [] };
  }
  return applyTag(state, false);
}

function scrollSpeed(state: DashState): number {
  const ramp = Math.min(1, state.elapsedMs / 90_000);
  const base = state.easy ? 0.046 + 0.026 * ramp : 0.062 + 0.046 * ramp;
  return state.burstKind === "blitz" ? base + 0.022 : base;
}

export function tickDash(
  state: DashState,
  dtMs: number,
  rng: () => number = Math.random,
): DashState {
  if (state.over || dtMs <= 0) return { ...state, events: [] };
  // A hand-off freezes the whole run (burst, invincibility and cooldown included);
  // only the countdown to Go keeps running.
  if (state.awaitingGo) {
    return {
      ...state,
      handoffMs: Math.max(0, state.handoffMs - dtMs),
      events: [],
    };
  }

  const events: SoundName[] = [];
  const elapsedMs = state.elapsedMs + dtMs;
  const stage = (Math.floor(elapsedMs / 20_000) % 3) as 0 | 1 | 2;
  const burstMs = Math.max(0, state.burstMs - dtMs);
  const burstKind = burstMs > 0 ? state.burstKind : null;
  const tagCooldownMs = Math.max(0, state.tagCooldownMs - dtMs);
  let hurtMs = Math.max(0, state.hurtMs - dtMs);
  let invincibleMs = Math.max(0, state.invincibleMs - dtMs);
  let activeSlot = state.activeSlot;
  let awaitingGo = false;
  let handoffMs = 0;
  let finalBurstKind = burstKind;
  let finalBurstMs = burstMs;
  let shieldArmed = state.shieldArmed;
  let hearts = state.hearts;
  let rawScore = state.rawScore;
  let nextId = state.nextId;

  // Vertical jump physics
  let vy = state.vy + GRAVITY * dtMs;
  let y = state.y + vy * dtMs;
  let jumpsUsed = state.jumpsUsed;
  if (y >= DASH_GROUND_Y) {
    y = DASH_GROUND_Y;
    vy = 0;
    jumpsUsed = 0;
  }

  const speed = scrollSpeed({ ...state, elapsedMs, burstKind });
  const dx = speed * dtMs;
  const distance = state.distance + dx;
  let nextDistancePointAt = state.nextDistancePointAt;
  while (distance >= nextDistancePointAt) {
    rawScore += 1;
    nextDistancePointAt += 12;
  }

  const pops: DashPop[] = state.pops
    .map((p) => ({ ...p, ageMs: p.ageMs + dtMs, y: p.y - 0.012 * dtMs }))
    .filter((p) => p.ageMs < POP_LIFE_MS);

  // Move & spawn obstacles
  let nextObstacleIn = state.nextObstacleIn - dx;
  const movedObstacles = state.obstacles
    .map((o) => ({ ...o, x: o.x - dx }))
    .filter((o) => o.x + o.w > -8);

  if (nextObstacleIn <= 0) {
    const kind = (Math.floor(rng() * 3) % 3) as 0 | 1 | 2;
    const h = kind === 0 ? 10 : kind === 1 ? 12 : 13.5;
    const w = kind === 2 ? 9.5 : 7.5;
    movedObstacles.push({
      id: nextId++,
      x: DASH_WORLD.w + 8,
      w,
      h,
      kind,
    });
    const minGap = state.easy ? 56 : 42;
    const span = state.easy ? 28 : 24;
    nextObstacleIn = minGap + rng() * span;
  }

  // Move & spawn collectibles
  let nextItemIn = state.nextItemIn - dx;
  const movedItems = state.items
    .map((it) => {
      let ix = it.x - dx;
      let iy = it.y;
      if (finalBurstKind === "magnet" && it.kind !== "highfive") {
        const dist = Math.hypot(DASH_RUNNER_X - ix, y - 7 - iy);
        if (dist < MAGNET_RADIUS && dist > 0.5) {
          const pull = Math.min(dist, 0.22 * dtMs);
          ix += ((DASH_RUNNER_X - ix) / dist) * pull;
          iy += ((y - 7 - iy) / dist) * pull;
        }
      }
      return { ...it, x: ix, y: iy };
    })
    .filter((it) => it.x > -10);

  if (nextItemIn <= 0) {
    const roll = rng();
    const highY = DASH_GROUND_Y - (14 + rng() * 24);
    if (roll < 0.14) {
      movedItems.push({
        id: nextId++,
        x: DASH_WORLD.w + 10,
        y: highY,
        kind: "highfive",
        slot: ((activeSlot + 1) % 3) as HeroSlot,
      });
    } else if (roll < 0.48) {
      const slot = (Math.floor(rng() * 3) % 3) as HeroSlot;
      movedItems.push({
        id: nextId++,
        x: DASH_WORLD.w + 10,
        y: highY,
        kind: "themed",
        slot,
      });
    } else {
      // Arc of 3 stars
      for (let i = 0; i < 3; i++) {
        movedItems.push({
          id: nextId++,
          x: DASH_WORLD.w + 10 + i * 8,
          y: highY - (i === 1 ? 5 : 0),
          kind: "star",
          slot: activeSlot,
        });
      }
    }
    nextItemIn = 26 + rng() * 18;
  }

  // Collect items (runner center around (DASH_RUNNER_X, y - 7.5))
  const keptItems: DashItem[] = [];
  for (const it of movedItems) {
    const hit = Math.hypot(it.x - DASH_RUNNER_X, it.y - (y - 7.5)) <= 10.5;
    if (!hit) {
      keptItems.push(it);
      continue;
    }
    if (it.kind === "highfive") {
      activeSlot = nextDashSlot({ ...state, activeSlot });
      if (state.pauseOnSwap) {
        awaitingGo = true;
        handoffMs = DASH_HANDOFF_PAUSE_MS;
      }
      finalBurstKind = burstForSlot(activeSlot);
      finalBurstMs = DASH_BURST_MS;
      if (finalBurstKind === "shield") shieldArmed = true;
      invincibleMs = DASH_SWAP_INVINCIBLE_MS;
      rawScore += 15;
      pops.push({
        id: nextId++,
        x: DASH_RUNNER_X,
        y: y - 18,
        text: "HIGH FIVE! +15",
        ageMs: 0,
      });
      events.push("bonus");
    } else if (it.kind === "themed") {
      const matched = it.slot === activeSlot;
      const pts = matched ? 30 : 20;
      rawScore += pts;
      pops.push({
        id: nextId++,
        x: it.x,
        y: it.y - 4,
        text: matched ? `2x! +${pts}` : `+${pts}`,
        ageMs: 0,
      });
      events.push(matched ? "bonus" : "pop");
    } else {
      rawScore += 10;
      events.push("pop");
    }
  }

  // Obstacle collisions (forgiving runner hitbox: x in [RUNNER_X - 4, RUNNER_X + 4], feet at y)
  const keptObstacles: DashObstacle[] = [];
  let over = false;
  for (const o of movedObstacles) {
    const overlapX =
      o.x < DASH_RUNNER_X + 4.2 && o.x + o.w > DASH_RUNNER_X - 4.2;
    const overlapY = y > DASH_GROUND_Y - o.h + 1.8;
    if (!overlapX || !overlapY) {
      keptObstacles.push(o);
      continue;
    }
    if (
      finalBurstKind === "blitz" ||
      finalBurstKind === "shield" ||
      shieldArmed
    ) {
      if (finalBurstKind !== "blitz" && finalBurstKind !== "shield") {
        shieldArmed = false;
      }
      rawScore += 25;
      pops.push({
        id: nextId++,
        x: o.x,
        y: DASH_GROUND_Y - o.h - 4,
        text: "SMASH! +25",
        ageMs: 0,
      });
      events.push("brick");
      continue;
    }
    // Swap invincibility and the post-hit grace both let the obstacle pass through.
    if (hurtMs > 0 || invincibleMs > 0) {
      keptObstacles.push(o);
      continue;
    }
    hearts = Math.max(0, hearts - 1);
    hurtMs = DASH_HURT_MS;
    if (hearts <= 0) {
      over = true;
      events.push("lose");
    } else {
      pops.push({
        id: nextId++,
        x: DASH_RUNNER_X,
        y: y - 16,
        text: "OOPS!",
        ageMs: 0,
      });
      events.push("bonk");
    }
  }

  return {
    easy: state.easy,
    activeSlot,
    hearts,
    y,
    vy,
    jumpsUsed,
    burstKind: finalBurstKind,
    burstMs: finalBurstMs,
    shieldArmed,
    tagCooldownMs,
    hurtMs,
    invincibleMs,
    rotation: state.rotation,
    pauseOnSwap: state.pauseOnSwap,
    awaitingGo,
    handoffMs,
    distance,
    nextDistancePointAt,
    rawScore,
    elapsedMs,
    stage,
    obstacles: keptObstacles,
    items: keptItems,
    pops,
    nextObstacleIn,
    nextItemIn,
    nextId,
    over,
    events,
  };
}
