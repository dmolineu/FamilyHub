import { describe, expect, it } from "vitest";
import {
  newPancakeState,
  PANCAKE_BURN_MS,
  PANCAKE_COOK_MS,
  PANCAKE_DONE_MS,
  PANCAKE_JARS,
  PANCAKE_ROUND_MS,
  PANCAKE_SPOTS,
  PANCAKE_TRASH,
  PANCAKE_WORLD,
  type PancakeOrder,
  type PancakeState,
  tapKitchen,
  ticketRect,
  tickPancakes,
} from "./pancake-rush";

const mid = () => 0.5;
const spot = (i: number) => PANCAKE_SPOTS[i];
const tapSpot = (s: PancakeState, i: number) =>
  tapKitchen(s, spot(i).x, spot(i).y);
const tapJar = (s: PancakeState, kind: string) => {
  const jar = PANCAKE_JARS.find((j) => j.kind === kind);
  if (!jar) throw new Error(`no jar ${kind}`);
  return tapKitchen(s, jar.x, jar.y);
};
const tapTicket = (s: PancakeState, i: number) => {
  const r = ticketRect(i);
  return tapKitchen(s, r.x + r.w / 2, r.y + r.h / 2);
};

/** A kitchen with no new orders coming, and the given open orders. */
function withOrders(orders: PancakeOrder[]): PancakeState {
  return { ...newPancakeState(), orders, nextOrderIn: 999_999 };
}

const order = (
  id: number,
  count: number,
  topping: "berries" | "sprinkles" | "banana",
  patienceMs = 30_000,
): PancakeOrder => ({ id, count, topping, patienceMs, maxPatienceMs: 30_000 });

/** Pours on spot i and cooks it through to golden. */
function cookOne(s: PancakeState, i: number): PancakeState {
  let out = tapSpot(s, i);
  out = tickPancakes(out, PANCAKE_COOK_MS, mid);
  out = tapSpot(out, i);
  return tickPancakes(out, PANCAKE_DONE_MS, mid);
}

describe("pancake-rush logic", () => {
  it("opens a 2-minute kitchen with 3 empty griddle spots, an empty plate and a first order", () => {
    expect(PANCAKE_WORLD).toEqual({ w: 160, h: 90 });
    expect(PANCAKE_ROUND_MS).toBe(120_000);
    const s = newPancakeState({ players: [1, 0] });
    expect(s.players).toEqual([0, 1]);
    expect(s.griddle).toEqual([null, null, null]);
    expect(s.plate).toEqual({ count: 0, topping: null });
    expect(s.orders).toHaveLength(1);
    expect(newPancakeState().players).toEqual([0]);
  });

  it("pour, wait for bubbles, flip, cook to golden", () => {
    let s = tapSpot(withOrders([]), 0);
    expect(s.griddle[0]?.stage).toBe("batter");
    // Too early to flip: nothing happens.
    s = tapSpot(tickPancakes(s, PANCAKE_COOK_MS - 100, mid), 0);
    expect(s.griddle[0]?.stage).toBe("batter");
    s = tickPancakes(s, 100, mid);
    expect(s.griddle[0]?.stage).toBe("flip-me");
    s = tapSpot(s, 0);
    expect(s.griddle[0]?.stage).toBe("flipped");
    s = tickPancakes(s, PANCAKE_DONE_MS, mid);
    expect(s.griddle[0]?.stage).toBe("done");
  });

  it("a pancake left too long burns, and a tap throws the burnt one away", () => {
    let s = tapSpot(withOrders([]), 1);
    s = tickPancakes(s, PANCAKE_COOK_MS + PANCAKE_BURN_MS, mid);
    expect(s.griddle[1]?.stage).toBe("burnt");
    s = tapSpot(s, 1);
    expect(s.griddle[1]).toBeNull();

    let golden = cookOne(withOrders([]), 2);
    golden = tickPancakes(golden, PANCAKE_BURN_MS, mid);
    expect(golden.griddle[2]?.stage).toBe("burnt");
  });

  it("a golden pancake goes onto the plate, up to 3", () => {
    // Three pancakes cooked side by side.
    let s = withOrders([]);
    for (const i of [0, 1, 2]) s = tapSpot(s, i);
    s = tickPancakes(s, PANCAKE_COOK_MS, mid);
    for (const i of [0, 1, 2]) s = tapSpot(s, i);
    s = tickPancakes(s, PANCAKE_DONE_MS, mid);
    for (const i of [0, 1, 2]) s = tapSpot(s, i);
    expect(s.plate.count).toBe(3);
    expect(s.griddle).toEqual([null, null, null]);
    s = tapSpot(cookOne(s, 0), 0);
    expect(s.plate.count).toBe(3);
    expect(s.griddle[0]?.stage).toBe("done");
  });

  it("a topping goes on only once there are pancakes, and the trash clears the plate", () => {
    let s = tapJar(withOrders([]), "berries");
    expect(s.plate.topping).toBeNull();
    s = tapSpot(cookOne(s, 0), 0);
    s = tapJar(s, "banana");
    expect(s.plate).toEqual({ count: 1, topping: "banana" });
    s = tapJar(s, "sprinkles");
    expect(s.plate.topping).toBe("sprinkles");
    s = tapKitchen(s, PANCAKE_TRASH.x, PANCAKE_TRASH.y);
    expect(s.plate).toEqual({ count: 0, topping: null });
  });

  it("serving the right plate to a ticket scores 20 a pancake, with a bonus when quick", () => {
    let s = withOrders([order(7, 2, "berries", 25_000), order(8, 1, "banana")]);
    s = tapSpot(cookOne(s, 0), 0);
    s = tapSpot(cookOne(s, 1), 1);
    s = tapJar(s, "berries");
    // The wrong ticket: nothing is served.
    const wrong = tapTicket(s, 1);
    expect(wrong.orders).toHaveLength(2);
    expect(wrong.plate.count).toBe(2);
    expect(wrong.score).toBe(0);

    s = tapTicket(s, 0);
    expect(s.orders.map((o) => o.id)).toEqual([8]);
    expect(s.plate).toEqual({ count: 0, topping: null });
    expect(s.score).toBe(2 * 20 + 15);
    expect(s.served).toBe(1);
    expect(s.events).toContain("goal");
  });

  it("no quick bonus once the customer has waited past half their patience", () => {
    let s = withOrders([order(1, 1, "banana", 10_000)]);
    s = tapSpot(cookOne(s, 0), 0);
    s = tapTicket(tapJar(s, "banana"), 0);
    expect(s.score).toBe(20);
  });

  it("orders run out of patience and leave; new ones keep coming, at most 3 open", () => {
    let s = withOrders([order(1, 1, "banana", 1000)]);
    s = tickPancakes(s, 1100, mid);
    expect(s.orders).toHaveLength(0);
    expect(s.missed).toBe(1);

    s = { ...newPancakeState(), nextOrderIn: 0 };
    for (let i = 0; i < 40; i++) s = tickPancakes(s, 1000, mid);
    expect(s.orders.length).toBeLessThanOrEqual(3);
    expect(s.orders.length).toBeGreaterThan(0);
  });

  it("the kitchen closes after 2 minutes, and then nothing changes", () => {
    let s = tickPancakes(newPancakeState(), PANCAKE_ROUND_MS, mid);
    expect(s.over).toBe(true);
    const after = tapSpot(tickPancakes(s, 1000, mid), 0);
    expect(after.griddle[0]).toBeNull();
    expect(after.elapsedMs).toBe(s.elapsedMs);
    s = newPancakeState();
    expect(s.over).toBe(false);
  });
});
