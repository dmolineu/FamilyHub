/**
 * Treasure Drop: 1 to 3 players stand at the 27" touchscreen (or 1 solo on any screen)
 * dragging the three cartoon kid heroes freely across the stage for 60 seconds, with a
 * final 10-second Star Frenzy. Siblings pass smoothly through each other without
 * blocking. Catching a treasure themed to your hero earns a 2x bonus (+20), while silly
 * hazards trigger a 1-second comic "Oops!" wobble and -5 points (clamped at 0) without
 * ending anyone's round early.
 */
import type { SoundName } from "@/lib/game-sound";
import type { HeroSlot } from "./tag-team-dash";

export const DROP_WORLD = { w: 160, h: 90 } as const;
export const DROP_ROUND_MS = 60_000;
export const DROP_FRENZY_FROM_MS = 50_000;
export const CATCHER_Y = 74;
export const CATCHER_MIN_X = 14;
export const CATCHER_MAX_X = 146;

export type DropMode = "coop" | "vs";

export interface Catcher {
  slot: HeroSlot;
  x: number;
  homeX: number;
  score: number;
  cheerMs: number;
  oopsMs: number;
}

export interface FallingDrop {
  id: number;
  x: number;
  y: number;
  vy: number;
  kind: "star" | "themed" | "hazard";
  slot: HeroSlot;
}

export interface DropPop {
  id: number;
  x: number;
  y: number;
  text: string;
  ageMs: number;
}

export interface DropState {
  mode: DropMode;
  catchers: Catcher[];
  drops: FallingDrop[];
  pops: DropPop[];
  teamScore: number;
  elapsedMs: number;
  frenzy: boolean;
  sinceSpawnMs: number;
  nextId: number;
  events: SoundName[];
}

const CATCH_RADIUS = 12.5;
const POP_LIFE_MS = 700;

function startPositions(count: number): number[] {
  if (count <= 1) return [80];
  if (count === 2) return [52, 108];
  return [34, 80, 126];
}

export function newDropState(opts?: {
  activeSlots?: HeroSlot[];
  mode?: DropMode;
}): DropState {
  const raw = opts?.activeSlots?.length
    ? opts.activeSlots
    : ([0] as HeroSlot[]);
  const unique = [...new Set(raw)].slice(0, 3) as HeroSlot[];
  const xs = startPositions(unique.length);
  return {
    mode: opts?.mode ?? "coop",
    catchers: unique.map((slot, idx) => ({
      slot,
      x: xs[idx],
      homeX: xs[idx],
      score: 0,
      cheerMs: 0,
      oopsMs: 0,
    })),
    drops: [],
    pops: [],
    teamScore: 0,
    elapsedMs: 0,
    frenzy: false,
    sinceSpawnMs: 260,
    nextId: 1,
    events: [],
  };
}

export function clampCatcherX(x: number): number {
  return Math.max(CATCHER_MIN_X, Math.min(CATCHER_MAX_X, x));
}

/** Moves one catcher freely across the stage; siblings never block each other. */
export function moveCatcher(
  state: DropState,
  slot: HeroSlot,
  x: number,
): DropState {
  const clamped = clampCatcherX(x);
  return {
    ...state,
    catchers: state.catchers.map((c) =>
      c.slot === slot ? { ...c, x: clamped } : c,
    ),
  };
}

/** Picks the closest active catcher not already claimed by another finger. */
export function nearestCatcher(
  state: DropState,
  worldX: number,
  claimed: ReadonlySet<HeroSlot>,
): HeroSlot | null {
  const free = state.catchers.filter((c) => !claimed.has(c.slot));
  const pool = free.length > 0 ? free : state.catchers;
  if (pool.length === 0) return null;
  let best = pool[0];
  let bestDist = Math.abs(pool[0].x - worldX);
  for (let i = 1; i < pool.length; i++) {
    const d = Math.abs(pool[i].x - worldX);
    if (d < bestDist) {
      best = pool[i];
      bestDist = d;
    }
  }
  return best.slot;
}

export function tickDrop(
  state: DropState,
  dtMs: number,
  rng: () => number = Math.random,
): DropState {
  if (state.elapsedMs >= DROP_ROUND_MS || dtMs <= 0) {
    return { ...state, events: [] };
  }

  const events: SoundName[] = [];
  const elapsedMs = Math.min(DROP_ROUND_MS, state.elapsedMs + dtMs);
  const frenzy = elapsedMs >= DROP_FRENZY_FROM_MS;
  if (frenzy && !state.frenzy) {
    events.push("goal");
  }

  let nextId = state.nextId;
  const catchers = state.catchers.map((c) => ({
    ...c,
    cheerMs: Math.max(0, c.cheerMs - dtMs),
    oopsMs: Math.max(0, c.oopsMs - dtMs),
  }));

  const pops: DropPop[] = state.pops
    .map((p) => ({ ...p, ageMs: p.ageMs + dtMs, y: p.y - 0.012 * dtMs }))
    .filter((p) => p.ageMs < POP_LIFE_MS);

  // Spawn drops biased gently toward active players' areas so reaching across is rare & fun
  let sinceSpawnMs = state.sinceSpawnMs + dtMs;
  const playerFactor = 1 + 0.28 * (catchers.length - 1);
  const baseInterval = frenzy ? 310 : 620 - 150 * (elapsedMs / DROP_ROUND_MS);
  const spawnEvery = baseInterval / playerFactor;
  const drops = state.drops
    .map((d) => ({ ...d, y: d.y + d.vy * dtMs }))
    .filter((d) => d.y < DROP_WORLD.h + 10);

  while (sinceSpawnMs >= spawnEvery) {
    sinceSpawnMs -= spawnEvery;
    const anchor =
      catchers[Math.floor(rng() * catchers.length) % catchers.length];
    const nearZone = rng() < 0.7;
    const rawX = nearZone
      ? anchor.homeX + (rng() * 2 - 1) * 24
      : 18 + rng() * (DROP_WORLD.w - 36);
    const x = clampCatcherX(rawX);

    const roll = rng();
    const hazardChance = frenzy ? 0.12 : elapsedMs < 4000 ? 0.1 : 0.22;
    let kind: FallingDrop["kind"] = "star";
    let slot: HeroSlot = anchor.slot;
    if (roll < hazardChance) {
      kind = "hazard";
      slot = (Math.floor(rng() * 3) % 3) as HeroSlot;
    } else if (roll < hazardChance + 0.48) {
      kind = "themed";
      // Pick from active heroes 80% of the time so 2x callouts happen often!
      if (rng() < 0.8) {
        slot =
          catchers[Math.floor(rng() * catchers.length) % catchers.length].slot;
      } else {
        slot = (Math.floor(rng() * 3) % 3) as HeroSlot;
      }
    }
    const vy = (frenzy ? 0.044 : 0.032) + rng() * 0.015;
    drops.push({ id: nextId++, x, y: -5, vy, kind, slot });
  }

  // Catch & hazard checks
  let teamScore = state.teamScore;
  const keptDrops: FallingDrop[] = [];
  for (const d of drops) {
    if (d.y < CATCHER_Y - 14 || d.y > CATCHER_Y + 8) {
      keptDrops.push(d);
      continue;
    }
    // Find closest catcher within CATCH_RADIUS (preferring the matching hero on ties!)
    let catcherIdx = -1;
    let bestMetric = Number.POSITIVE_INFINITY;
    for (let i = 0; i < catchers.length; i++) {
      const c = catchers[i];
      const dist = Math.hypot(d.x - c.x, d.y - (CATCHER_Y - 5));
      if (dist <= CATCH_RADIUS) {
        const tieBonus = d.kind === "themed" && d.slot === c.slot ? -2.5 : 0;
        if (dist + tieBonus < bestMetric) {
          bestMetric = dist + tieBonus;
          catcherIdx = i;
        }
      }
    }
    if (catcherIdx === -1) {
      keptDrops.push(d);
      continue;
    }

    const c = catchers[catcherIdx];
    if (d.kind === "hazard") {
      // Brief grace right after a bonk so overlapping mudballs don't double-punish
      if (c.oopsMs > 600) continue;
      c.oopsMs = 1000;
      c.cheerMs = 0;
      c.score = Math.max(0, c.score - 5);
      teamScore = Math.max(0, teamScore - 5);
      pops.push({
        id: nextId++,
        x: c.x,
        y: CATCHER_Y - 16,
        text: "OOPS! -5",
        ageMs: 0,
      });
      events.push("bonk");
    } else if (d.kind === "themed" && d.slot === c.slot) {
      c.score += 20;
      c.cheerMs = 550;
      teamScore += 20;
      pops.push({
        id: nextId++,
        x: c.x,
        y: CATCHER_Y - 16,
        text: "2x! +20",
        ageMs: 0,
      });
      events.push("bonus");
    } else {
      c.score += 10;
      c.cheerMs = Math.max(c.cheerMs, 320);
      teamScore += 10;
      pops.push({
        id: nextId++,
        x: c.x,
        y: CATCHER_Y - 15,
        text: "+10",
        ageMs: 0,
      });
      events.push("pop");
    }
  }

  return {
    mode: state.mode,
    catchers,
    drops: keptDrops,
    pops,
    teamScore,
    elapsedMs,
    frenzy,
    sinceSpawnMs,
    nextId,
    events,
  };
}

/** Headline at the end of a round for Team Co-op or Sibling Vs. */
export function dropWinnerText(
  state: DropState,
  heroNames: readonly [string, string, string],
): string {
  if (state.mode === "coop" || state.catchers.length <= 1) {
    return `Team score: ${state.teamScore}!`;
  }
  const ranked = [...state.catchers].sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const tied = ranked.filter((c) => c.score === top.score);
  const scoreboard = ranked.map((c) => c.score).join(" – ");
  if (tied.length > 1) {
    return `Tie game! ${scoreboard}`;
  }
  return `${heroNames[top.slot]} wins! ${scoreboard}`;
}
