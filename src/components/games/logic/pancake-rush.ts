/**
 * Pancake Rush: a 2-minute kitchen run by 1 to 3 kids together. The griddle is on the
 * left, the toppings and plate in the middle, the order tickets on the right, so the
 * kids standing at the wall naturally split the work. Tap an empty griddle spot to pour
 * batter; tap it when it bubbles to flip it; tap it when golden to put it on the plate
 * (up to 3). Tap a jar to top the plate, then tap the order ticket it matches to serve
 * it. A pancake left too long burns (tap to throw it away); the trash empties a wrong
 * plate. Each served pancake scores 20, plus 15 for an order served before its customer
 * has waited half their patience. A customer who waits too long leaves.
 */
import type { SoundName } from "@/lib/game-sound";
import type { HeroSlot } from "./tag-team-dash";

export const PANCAKE_WORLD = { w: 160, h: 90 } as const;
export const PANCAKE_ROUND_MS = 120_000;
/** Batter cooks this long before it bubbles and can be flipped. */
export const PANCAKE_COOK_MS = 2500;
/** After the flip, this long until golden. */
export const PANCAKE_DONE_MS = 2000;
/** A bubbling or golden pancake burns if left this long. */
export const PANCAKE_BURN_MS = 4000;

export type Topping = "berries" | "sprinkles" | "banana";
export type PancakeStage = "batter" | "flip-me" | "flipped" | "done" | "burnt";

export interface Pancake {
  stage: PancakeStage;
  /** Time in the current stage. */
  ms: number;
}

export interface Plate {
  count: number;
  topping: Topping | null;
}

export interface PancakeOrder {
  id: number;
  count: number;
  topping: Topping;
  patienceMs: number;
  maxPatienceMs: number;
}

export interface PancakePop {
  id: number;
  x: number;
  y: number;
  text: string;
  ageMs: number;
}

/** Where things are in the kitchen, in world units. */
export const PANCAKE_SPOTS = [
  { x: 12, y: 50 },
  { x: 28, y: 50 },
  { x: 44, y: 50 },
] as const;
export const PANCAKE_JARS: readonly { x: number; y: number; kind: Topping }[] =
  [
    { x: 66, y: 26, kind: "berries" },
    { x: 81, y: 26, kind: "sprinkles" },
    { x: 96, y: 26, kind: "banana" },
  ];
export const PANCAKE_PLATE = { x: 81, y: 56 } as const;
export const PANCAKE_TRASH = { x: 101, y: 66 } as const;
export const PANCAKE_MAX_ORDERS = 3;

/** The i-th order ticket's box on the right. */
export function ticketRect(i: number): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  return { x: 112, y: 6 + i * 23, w: 44, h: 20 };
}

export interface PancakeState {
  players: HeroSlot[];
  griddle: (Pancake | null)[];
  plate: Plate;
  orders: PancakeOrder[];
  nextOrderIn: number;
  nextOrderId: number;
  /** Per station (griddle, toppings, orders): time left of its cook's cheer. */
  cheerMs: [number, number, number];
  score: number;
  served: number;
  missed: number;
  elapsedMs: number;
  pops: PancakePop[];
  nextPopId: number;
  over: boolean;
  events: SoundName[];
}

const SPOT_RADIUS = 8;
const JAR_RADIUS = 7.5;
const TRASH_RADIUS = 5.5;
const POP_MS = 800;
const CHEER_MS = 450;
const TOPPINGS: Topping[] = ["berries", "sprinkles", "banana"];

function ramp(elapsedMs: number): number {
  return Math.min(1, elapsedMs / PANCAKE_ROUND_MS);
}

function makeOrder(
  id: number,
  elapsedMs: number,
  rng: () => number,
): PancakeOrder {
  const r = ramp(elapsedMs);
  const most = r < 0.15 ? 1 : r < 0.45 ? 2 : 3;
  const count = 1 + Math.floor(rng() * most);
  const topping = TOPPINGS[Math.floor(rng() * TOPPINGS.length) % 3];
  const patience = 40_000 - 12_000 * r;
  return { id, count, topping, patienceMs: patience, maxPatienceMs: patience };
}

export function newPancakeState(opts?: { players?: HeroSlot[] }): PancakeState {
  const picked = [...new Set(opts?.players ?? [])].sort(
    (a, b) => a - b,
  ) as HeroSlot[];
  const players: HeroSlot[] = picked.length > 0 ? picked : [0];
  return {
    players,
    griddle: [null, null, null],
    plate: { count: 0, topping: null },
    orders: [
      {
        id: 1,
        count: 1,
        topping: "berries",
        patienceMs: 40_000,
        maxPatienceMs: 40_000,
      },
    ],
    nextOrderIn: 9000,
    nextOrderId: 2,
    cheerMs: [0, 0, 0],
    score: 0,
    served: 0,
    missed: 0,
    elapsedMs: 0,
    pops: [],
    nextPopId: 1,
    over: false,
    events: [],
  };
}

function pop(
  state: PancakeState,
  x: number,
  y: number,
  text: string,
): Pick<PancakeState, "pops" | "nextPopId"> {
  return {
    pops: [...state.pops, { id: state.nextPopId, x, y, text, ageMs: 0 }],
    nextPopId: state.nextPopId + 1,
  };
}

function cheer(
  state: PancakeState,
  station: 0 | 1 | 2,
): [number, number, number] {
  const c = [...state.cheerMs] as [number, number, number];
  c[station] = CHEER_MS;
  return c;
}

function within(
  x: number,
  y: number,
  p: { x: number; y: number },
  r: number,
): boolean {
  return Math.hypot(p.x - x, p.y - y) <= r;
}

function serve(state: PancakeState, index: number): PancakeState {
  const o = state.orders[index];
  const r = ticketRect(index);
  const plate = state.plate;
  if (plate.count !== o.count || plate.topping !== o.topping) {
    return {
      ...state,
      ...pop(state, r.x + r.w / 2, r.y + r.h + 2, "Not quite!"),
      events: ["bonk"],
    };
  }
  const quick = o.patienceMs > o.maxPatienceMs / 2;
  const points = 20 * o.count + (quick ? 15 : 0);
  return {
    ...state,
    orders: state.orders.filter((_, i) => i !== index),
    plate: { count: 0, topping: null },
    score: state.score + points,
    served: state.served + 1,
    cheerMs: cheer(state, 2),
    ...pop(state, r.x + r.w / 2, r.y + r.h / 2, `+${points}`),
    events: ["goal"],
  };
}

/** A tap at (x, y) in the kitchen: a ticket, a jar, the trash or a griddle spot. */
export function tapKitchen(
  state: PancakeState,
  x: number,
  y: number,
): PancakeState {
  if (state.over) return { ...state, events: [] };

  for (let i = 0; i < state.orders.length; i++) {
    const r = ticketRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return serve(state, i);
    }
  }

  for (const jar of PANCAKE_JARS) {
    if (!within(x, y, jar, JAR_RADIUS)) continue;
    if (state.plate.count === 0) {
      return {
        ...state,
        ...pop(state, PANCAKE_PLATE.x, PANCAKE_PLATE.y - 8, "Pancakes first!"),
        events: ["bonk"],
      };
    }
    return {
      ...state,
      plate: { ...state.plate, topping: jar.kind },
      cheerMs: cheer(state, 1),
      events: ["pop"],
    };
  }

  if (within(x, y, PANCAKE_TRASH, TRASH_RADIUS)) {
    if (state.plate.count === 0 && state.plate.topping === null) {
      return { ...state, events: [] };
    }
    return {
      ...state,
      plate: { count: 0, topping: null },
      events: ["bonk"],
    };
  }

  for (let i = 0; i < PANCAKE_SPOTS.length; i++) {
    if (!within(x, y, PANCAKE_SPOTS[i], SPOT_RADIUS)) continue;
    const cake = state.griddle[i];
    const griddle = [...state.griddle];
    if (!cake) {
      griddle[i] = { stage: "batter", ms: 0 };
      return { ...state, griddle, cheerMs: cheer(state, 0), events: ["pop"] };
    }
    if (cake.stage === "flip-me") {
      griddle[i] = { stage: "flipped", ms: 0 };
      return {
        ...state,
        griddle,
        cheerMs: cheer(state, 0),
        events: ["bounce"],
      };
    }
    if (cake.stage === "burnt") {
      griddle[i] = null;
      return { ...state, griddle, events: ["bonk"] };
    }
    if (cake.stage === "done") {
      if (state.plate.count >= 3) {
        return {
          ...state,
          ...pop(state, PANCAKE_PLATE.x, PANCAKE_PLATE.y - 8, "Plate full!"),
          events: ["bonk"],
        };
      }
      griddle[i] = null;
      return {
        ...state,
        griddle,
        plate: { ...state.plate, count: state.plate.count + 1 },
        cheerMs: cheer(state, 0),
        events: ["pop"],
      };
    }
    return { ...state, events: [] };
  }
  return { ...state, events: [] };
}

/** Cooks a pancake on by `dtMs`, through as many stages as that time covers. */
function cook(cake: Pancake, dtMs: number): Pancake {
  let current = cookStep({ ...cake, ms: cake.ms + dtMs });
  for (let guard = 0; guard < 4; guard++) {
    const next = cookStep(current);
    if (next.stage === current.stage) break;
    current = next;
  }
  return current;
}

/** One stage change at most, if the pancake has been in its stage long enough. */
function cookStep(cake: Pancake): Pancake {
  const ms = cake.ms;
  switch (cake.stage) {
    case "batter":
      return ms >= PANCAKE_COOK_MS
        ? { stage: "flip-me", ms: ms - PANCAKE_COOK_MS }
        : { stage: "batter", ms };
    case "flip-me":
      return ms >= PANCAKE_BURN_MS
        ? { stage: "burnt", ms: 0 }
        : { stage: "flip-me", ms };
    case "flipped":
      return ms >= PANCAKE_DONE_MS
        ? { stage: "done", ms: ms - PANCAKE_DONE_MS }
        : { stage: "flipped", ms };
    case "done":
      return ms >= PANCAKE_BURN_MS
        ? { stage: "burnt", ms: 0 }
        : { stage: "done", ms };
    default:
      return { ...cake, ms };
  }
}

/** Moves the kitchen on by `dtMs`: pancakes cook (or burn), customers wait, new ones come. */
export function tickPancakes(
  state: PancakeState,
  dtMs: number,
  rng: () => number = Math.random,
): PancakeState {
  if (state.over || dtMs <= 0) return { ...state, events: [] };
  const events: SoundName[] = [];
  const elapsedMs = Math.min(PANCAKE_ROUND_MS, state.elapsedMs + dtMs);

  const griddle = state.griddle.map((cake) => {
    if (!cake) return null;
    const next = cook(cake, dtMs);
    if (next.stage === "burnt" && cake.stage !== "burnt") events.push("lose");
    return next;
  });

  let { nextPopId, missed, nextOrderId } = state;
  const pops = state.pops
    .map((p) => ({ ...p, ageMs: p.ageMs + dtMs, y: p.y - dtMs * 0.006 }))
    .filter((p) => p.ageMs < POP_MS);

  const orders: PancakeOrder[] = [];
  state.orders.forEach((o, i) => {
    const patienceMs = o.patienceMs - dtMs;
    if (patienceMs > 0) {
      orders.push({ ...o, patienceMs });
      return;
    }
    missed += 1;
    const r = ticketRect(i);
    pops.push({
      id: nextPopId++,
      x: r.x + r.w / 2,
      y: r.y + r.h / 2,
      text: "Too slow!",
      ageMs: 0,
    });
    events.push("bonk");
  });

  let nextOrderIn = state.nextOrderIn - dtMs;
  if (nextOrderIn <= 0) {
    if (orders.length < PANCAKE_MAX_ORDERS) {
      orders.push(makeOrder(nextOrderId++, elapsedMs, rng));
      events.push("bounce");
    }
    nextOrderIn = (9000 - 3000 * ramp(elapsedMs)) * (0.85 + 0.3 * rng());
  }

  const cheerMs = state.cheerMs.map((c) => Math.max(0, c - dtMs)) as [
    number,
    number,
    number,
  ];
  const over = elapsedMs >= PANCAKE_ROUND_MS;
  if (over) events.push("goal");

  return {
    ...state,
    griddle,
    orders,
    nextOrderIn,
    nextOrderId,
    cheerMs,
    missed,
    elapsedMs,
    pops,
    nextPopId,
    over,
    events,
  };
}
