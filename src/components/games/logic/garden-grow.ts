/**
 * Garden Grow: a calm 90-second round where 1 to 3 kids each tend their own bed of a
 * shared garden, side by side: sports-ball trees, unicorn flowers or dino ferns, by
 * hero. Tap an empty plot to plant a seed; tap a thirsty plant (it shows a water drop)
 * to water it, and it grows a stage; the third watering makes it bloom. Weeds pop up on
 * empty plots and slow the growing in their bed until someone pulls them. Water +5,
 * weed +10, bloom +30. At the end the finished garden can be saved to the family's
 * photos.
 */
import type { SoundName } from "@/lib/game-sound";
import type { HeroSlot } from "./tag-team-dash";

export const GARDEN_WORLD = { w: 160, h: 90 } as const;
export const GARDEN_ROUND_MS = 90_000;
/** How long a watered plant takes to grow one stage (twice as long beside a weed). */
export const GARDEN_GROW_MS = 2500;
/** The stage at which a plant has bloomed. */
export const GARDEN_BLOOM = 3;
/** The two rows of plots, from the top. */
export const GARDEN_ROW_Y = [52, 74] as const;

export interface GardenPlot {
  /** Index into `beds`. */
  bed: number;
  kind: "empty" | "weed" | "plant";
  stage: number;
  thirsty: boolean;
  /** Growing time left after a watering; 0 when not growing. */
  growMs: number;
  /** Time until a grown plant is thirsty again. */
  thirstIn: number;
}

export interface GardenPop {
  id: number;
  x: number;
  y: number;
  text: string;
  ageMs: number;
}

export interface GardenState {
  /** The hero tending each bed, left to right. */
  beds: HeroSlot[];
  plots: GardenPlot[];
  score: number;
  elapsedMs: number;
  nextWeedIn: number;
  /** Per bed: time left of its gardener's cheer. */
  cheerMs: number[];
  pops: GardenPop[];
  nextPopId: number;
  over: boolean;
  events: SoundName[];
}

const POP_MS = 800;
const CHEER_MS = 450;
const RAMP_MS = GARDEN_ROUND_MS;

/** Plot columns per bed: fewer beds get more columns each. */
function columns(beds: number): number {
  return beds === 1 ? 5 : beds === 2 ? 3 : 2;
}

function emptyPlot(bed: number): GardenPlot {
  return {
    bed,
    kind: "empty",
    stage: 0,
    thirsty: false,
    growMs: 0,
    thirstIn: 0,
  };
}

export function newGardenState(opts?: { players?: HeroSlot[] }): GardenState {
  const picked = [...new Set(opts?.players ?? [])].sort(
    (a, b) => a - b,
  ) as HeroSlot[];
  const beds: HeroSlot[] = picked.length > 0 ? picked : [0];
  const perBed = columns(beds.length) * GARDEN_ROW_Y.length;
  const plots: GardenPlot[] = [];
  beds.forEach((_, bed) => {
    for (let i = 0; i < perBed; i++) plots.push(emptyPlot(bed));
  });
  return {
    beds,
    plots,
    score: 0,
    elapsedMs: 0,
    nextWeedIn: 6000,
    cheerMs: beds.map(() => 0),
    pops: [],
    nextPopId: 1,
    over: false,
    events: [],
  };
}

/** The left and right edges of bed `bed`. */
export function bedBounds(
  state: GardenState,
  bed: number,
): { x0: number; x1: number } {
  const w = GARDEN_WORLD.w / state.beds.length;
  return { x0: bed * w, x1: (bed + 1) * w };
}

/** The centre of plot `index`. */
export function plotCenter(
  state: GardenState,
  index: number,
): { x: number; y: number } {
  const plot = state.plots[index];
  const first = state.plots.findIndex((p) => p.bed === plot.bed);
  const within = index - first;
  const cols = columns(state.beds.length);
  const { x0, x1 } = bedBounds(state, plot.bed);
  const col = within % cols;
  const row = Math.floor(within / cols);
  return {
    x: x0 + ((col + 0.5) * (x1 - x0)) / cols,
    y: GARDEN_ROW_Y[row],
  };
}

/** How many plants have bloomed. */
export function gardenBlooms(state: GardenState): number {
  return state.plots.filter(
    (p) => p.kind === "plant" && p.stage >= GARDEN_BLOOM,
  ).length;
}

function hitRadius(state: GardenState): number {
  const spacing =
    GARDEN_WORLD.w / state.beds.length / columns(state.beds.length);
  return Math.min(9, spacing / 2);
}

/** A tap at (x, y): plants a seed, waters a thirsty plant or pulls a weed. */
export function tapGarden(
  state: GardenState,
  x: number,
  y: number,
): GardenState {
  if (state.over) return { ...state, events: [] };
  const r = hitRadius(state);
  const index = state.plots.findIndex((_, i) => {
    const c = plotCenter(state, i);
    return Math.hypot(c.x - x, c.y - y) <= r;
  });
  if (index < 0) return { ...state, events: [] };
  const plot = state.plots[index];
  const c = plotCenter(state, index);
  const plots = [...state.plots];
  const cheerMs = state.cheerMs.map((m, b) => (b === plot.bed ? CHEER_MS : m));

  if (plot.kind === "empty") {
    plots[index] = { ...plot, kind: "plant", stage: 0, thirsty: true };
    return { ...state, plots, cheerMs, events: ["pop"] };
  }
  if (plot.kind === "weed") {
    plots[index] = emptyPlot(plot.bed);
    return {
      ...state,
      plots,
      cheerMs,
      score: state.score + 10,
      pops: [
        ...state.pops,
        { id: state.nextPopId, x: c.x, y: c.y - 8, text: "+10", ageMs: 0 },
      ],
      nextPopId: state.nextPopId + 1,
      events: ["pop"],
    };
  }
  if (!plot.thirsty) return { ...state, events: [] };
  plots[index] = { ...plot, thirsty: false, growMs: GARDEN_GROW_MS };
  return {
    ...state,
    plots,
    cheerMs,
    score: state.score + 5,
    events: ["bounce"],
  };
}

/** Moves the garden on by `dtMs`: watered plants grow, grown ones get thirsty, weeds appear. */
export function tickGarden(
  state: GardenState,
  dtMs: number,
  rng: () => number = Math.random,
): GardenState {
  if (state.over || dtMs <= 0) return { ...state, events: [] };
  const events: SoundName[] = [];
  const elapsedMs = Math.min(GARDEN_ROUND_MS, state.elapsedMs + dtMs);
  let { score, nextPopId } = state;
  const pops = state.pops
    .map((p) => ({ ...p, ageMs: p.ageMs + dtMs, y: p.y - dtMs * 0.006 }))
    .filter((p) => p.ageMs < POP_MS);

  const weedyBeds = new Set(
    state.plots.filter((p) => p.kind === "weed").map((p) => p.bed),
  );
  const plots = state.plots.map((plot, i) => {
    if (plot.kind !== "plant") return plot;
    if (plot.growMs > 0) {
      const growMs = plot.growMs - dtMs * (weedyBeds.has(plot.bed) ? 0.5 : 1);
      if (growMs > 0) return { ...plot, growMs };
      const stage = plot.stage + 1;
      if (stage >= GARDEN_BLOOM) {
        score += 30;
        const c = plotCenter(state, i);
        pops.push({
          id: nextPopId++,
          x: c.x,
          y: c.y - 12,
          text: "BLOOM +30",
          ageMs: 0,
        });
        events.push("bonus");
        return { ...plot, stage, growMs: 0, thirsty: false, thirstIn: 0 };
      }
      return {
        ...plot,
        stage,
        growMs: 0,
        thirstIn: 1500 + rng() * 1500,
      };
    }
    if (!plot.thirsty && plot.stage < GARDEN_BLOOM && plot.thirstIn > 0) {
      const thirstIn = plot.thirstIn - dtMs;
      return thirstIn > 0
        ? { ...plot, thirstIn }
        : { ...plot, thirstIn: 0, thirsty: true };
    }
    return plot;
  });

  let nextWeedIn = state.nextWeedIn - dtMs;
  if (nextWeedIn <= 0) {
    const empties = plots
      .map((p, i) => (p.kind === "empty" ? i : -1))
      .filter((i) => i >= 0);
    if (empties.length > 0) {
      const pick = empties[Math.floor(rng() * empties.length) % empties.length];
      plots[pick] = { ...plots[pick], kind: "weed" };
      events.push("bonk");
    }
    const ramp = Math.min(1, elapsedMs / RAMP_MS);
    nextWeedIn = (6000 - 2500 * ramp) * (0.8 + 0.4 * rng());
  }

  const cheerMs = state.cheerMs.map((m) => Math.max(0, m - dtMs));
  const over = elapsedMs >= GARDEN_ROUND_MS;
  if (over) events.push("goal");

  return {
    ...state,
    plots,
    score,
    elapsedMs,
    nextWeedIn,
    cheerMs,
    pops,
    nextPopId,
    over,
    events,
  };
}
