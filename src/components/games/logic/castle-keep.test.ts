import { describe, expect, it } from "vitest";
import {
  KEEP_GEM_MS,
  KEEP_POWER_MS,
  KEEP_TAP_RADIUS,
  KEEP_WALL_HP,
  KEEP_WALL_Y,
  KEEP_WORLD,
  type KeepInvader,
  type KeepState,
  laneBounds,
  newKeepState,
  tapKeep,
  tickKeep,
} from "./castle-keep";

const never = () => 0.999;

function withInvaders(s: KeepState, invaders: KeepInvader[]): KeepState {
  return { ...s, invaders, nextSpawnIn: s.nextSpawnIn.map(() => 99_999) };
}

const invader = (
  id: number,
  lane: number,
  x: number,
  y: number,
): KeepInvader => ({ id, lane, x, y, speed: 10 });

describe("castle-keep logic", () => {
  it("gives each picked kid one lane of the wall, full height, side by side", () => {
    expect(KEEP_WORLD).toEqual({ w: 160, h: 90 });
    const s = newKeepState({ players: [2, 0] });
    expect(s.lanes).toEqual([0, 2]);
    expect(s.wallHp).toEqual([KEEP_WALL_HP, KEEP_WALL_HP]);
    expect(laneBounds(s, 0)).toEqual({ x0: 0, x1: 80 });
    expect(laneBounds(s, 1)).toEqual({ x0: 80, x1: 160 });
    expect(newKeepState({ players: [] }).lanes).toEqual([0]);
    expect(newKeepState({ players: [1] }).lanes).toEqual([1]);
    expect(newKeepState({ players: [0, 1, 2] }).lanes).toHaveLength(3);
  });

  it("spawns invaders in every lane, inside that lane, walking toward the wall", () => {
    let s = newKeepState({ players: [0, 1, 2] });
    for (let i = 0; i < 40; i++) s = tickKeep(s, 100, () => 0.5);
    const lanesSeen = new Set(s.invaders.map((v) => v.lane));
    expect(lanesSeen).toEqual(new Set([0, 1, 2]));
    for (const v of s.invaders) {
      const { x0, x1 } = laneBounds(s, v.lane);
      expect(v.x).toBeGreaterThanOrEqual(x0);
      expect(v.x).toBeLessThanOrEqual(x1);
      expect(v.y).toBeLessThan(KEEP_WALL_Y);
    }
    const before = s.invaders[0];
    const after = tickKeep(s, 100, never).invaders.find(
      (v) => v.id === before.id,
    );
    expect(after?.y).toBeGreaterThan(before.y);
  });

  it("a tap knocks out the nearest invader in reach, in any lane, for 10 points", () => {
    let s = withInvaders(newKeepState({ players: [0, 1] }), [
      invader(1, 0, 40, 30),
      invader(2, 1, 120, 30),
    ]);
    // A sibling helps out in the other lane.
    s = tapKeep(s, 118, 32);
    expect(s.invaders.map((v) => v.id)).toEqual([1]);
    expect(s.score).toBe(10);
    expect(s.events).toContain("pop");

    const missed = tapKeep(s, 40 + KEEP_TAP_RADIUS + 1, 30);
    expect(missed.invaders).toHaveLength(1);
    expect(missed.score).toBe(10);
  });

  it("an invader reaching the wall knocks a brick off that lane only", () => {
    let s = withInvaders(newKeepState({ players: [0, 1] }), [
      invader(1, 1, 120, KEEP_WALL_Y - 0.5),
    ]);
    s = tickKeep(s, 100, never);
    expect(s.invaders).toHaveLength(0);
    expect(s.wallHp).toEqual([KEEP_WALL_HP, KEEP_WALL_HP - 1]);
    expect(s.hitMs[1]).toBeGreaterThan(0);
    expect(s.over).toBe(false);
  });

  it("the whole team loses when any one lane's wall falls", () => {
    let s = withInvaders(newKeepState({ players: [0, 1, 2] }), [
      invader(1, 2, 140, KEEP_WALL_Y - 0.5),
    ]);
    s = { ...s, wallHp: [KEEP_WALL_HP, KEEP_WALL_HP, 1] };
    s = tickKeep(s, 100, never);
    expect(s.over).toBe(true);
    expect(s.events).toContain("lose");
    const frozen = tickKeep(s, 1000, never);
    expect(frozen.elapsedMs).toBe(s.elapsedMs);
    expect(tapKeep(s, 140, 30).score).toBe(s.score);
  });

  it("gets harder: invaders come faster and more often as time goes on", () => {
    const early = newKeepState({ players: [0] });
    let late = { ...newKeepState({ players: [0] }), elapsedMs: 120_000 };
    late = withInvaders(late, []);
    late = { ...late, nextSpawnIn: [0] };
    const lateSpawned = tickKeep(late, 16, () => 0.5);
    let earlySpawned = { ...early, nextSpawnIn: [0] };
    earlySpawned = tickKeep(earlySpawned, 16, () => 0.5);
    expect(lateSpawned.invaders[0].speed).toBeGreaterThan(
      earlySpawned.invaders[0].speed,
    );
    expect(lateSpawned.nextSpawnIn[0]).toBeLessThan(
      earlySpawned.nextSpawnIn[0],
    );
  });

  describe("power gems", () => {
    const gemState = (kind: "blitz" | "shield" | "slow") =>
      withInvaders(
        {
          ...newKeepState({ players: [0, 1] }),
          gem: { id: 50, kind, x: 80, y: 30, ageMs: 0 },
          nextGemIn: 99_999,
        },
        [invader(1, 0, 30, 40), invader(2, 1, 130, 50)],
      );

    it("a gem appears now and then and fades if nobody grabs it", () => {
      let s = { ...newKeepState({ players: [0] }), nextGemIn: 10 };
      s = tickKeep(s, 20, () => 0.5);
      expect(s.gem).not.toBeNull();
      s = tickKeep(s, KEEP_GEM_MS + 10, never);
      expect(s.gem).toBeNull();
    });

    it("Blitz knocks out every invader on screen", () => {
      const s = tapKeep(gemState("blitz"), 80, 31);
      expect(s.gem).toBeNull();
      expect(s.invaders).toHaveLength(0);
      expect(s.score).toBe(25 + 2 * 10);
      expect(s.events).toContain("bonus");
    });

    it("Shield keeps every lane's wall safe for a while", () => {
      let s = tapKeep(gemState("shield"), 80, 30);
      expect(s.powerKind).toBe("shield");
      expect(s.powerMs).toBe(KEEP_POWER_MS);
      s = withInvaders(s, [invader(3, 0, 30, KEEP_WALL_Y - 0.5)]);
      s = tickKeep(s, 100, never);
      expect(s.wallHp).toEqual([KEEP_WALL_HP, KEEP_WALL_HP]);
      expect(s.invaders).toHaveLength(0);
    });

    it("Slow makes every invader crawl until it wears off", () => {
      const normal = tickKeep(gemState("slow"), 100, never);
      const slowed = tickKeep(tapKeep(gemState("slow"), 80, 30), 100, never);
      const dy = (st: KeepState) =>
        (st.invaders.find((v) => v.id === 1)?.y ?? 0) - 40;
      expect(dy(slowed)).toBeLessThan(dy(normal) / 2);
      let s = tapKeep(gemState("slow"), 80, 30);
      s = withInvaders(s, []);
      for (let i = 0; i < KEEP_POWER_MS / 100 + 1; i++)
        s = tickKeep(s, 100, never);
      expect(s.powerKind).toBeNull();
    });
  });

  it("the score is what the team earned", () => {
    expect(newKeepState().score).toBe(0);
  });
});
