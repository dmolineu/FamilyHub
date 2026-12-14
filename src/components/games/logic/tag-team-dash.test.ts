import { describe, expect, it } from "vitest";
import {
  DASH_GROUND_Y,
  DASH_HANDOFF_PAUSE_MS,
  DASH_RUNNER_X,
  DASH_SWAP_INVINCIBLE_MS,
  DASH_TAG_COOLDOWN_MS,
  DASH_WORLD,
  dashFinalScore,
  dashRotation,
  jumpDash,
  newDashState,
  nextDashSlot,
  resumeDash,
  tagDash,
  tickDash,
} from "./tag-team-dash";

describe("tag-team-dash logic", () => {
  it("starts with 3 hearts on the chosen lead hero slot and jumps + double-jumps", () => {
    let s = newDashState({ startSlot: 1, easy: false });
    expect(s.activeSlot).toBe(1);
    expect(s.hearts).toBe(3);
    expect(s.y).toBe(DASH_GROUND_Y);
    expect(DASH_WORLD).toEqual({ w: 160, h: 90 });

    s = jumpDash(s);
    expect(s.vy).toBeLessThan(0);
    expect(s.jumpsUsed).toBe(1);
    expect(s.events).toContain("bounce");

    s = tickDash(s, 140, () => 0.5);
    expect(s.y).toBeLessThan(DASH_GROUND_Y);

    // Second tap mid-air performs a double-jump; a third tap mid-air is ignored.
    const midVy = s.vy;
    s = jumpDash(s);
    expect(s.jumpsUsed).toBe(2);
    expect(s.vy).toBeLessThan(midVy);
    const afterDoubleVy = s.vy;
    s = jumpDash(s);
    expect(s.jumpsUsed).toBe(2);
    expect(s.vy).toBe(afterDoubleVy);

    // Landing resets jumpsUsed back to 0.
    for (let i = 0; i < 40; i++) s = tickDash(s, 50, () => 0.99);
    expect(s.y).toBe(DASH_GROUND_Y);
    expect(s.jumpsUsed).toBe(0);
  });

  it("tagging rotates through all 3 heroes, activates signature burst powers, and enforces cooldown", () => {
    let s = newDashState({ startSlot: 0, easy: false });
    s = tagDash(s);
    expect(s.activeSlot).toBe(1);
    expect(s.burstKind).toBe("magnet");
    expect(s.burstMs).toBeGreaterThan(2000);
    expect(s.tagCooldownMs).toBe(DASH_TAG_COOLDOWN_MS);

    // Tagging while on cooldown does nothing.
    const blocked = tagDash(s);
    expect(blocked.activeSlot).toBe(1);

    // After cooldown expires, tagging advances to slot 2 (shield) and then wraps to slot 0 (blitz).
    s = { ...s, tagCooldownMs: 0 };
    s = tagDash(s);
    expect(s.activeSlot).toBe(2);
    expect(s.burstKind).toBe("shield");
    expect(s.shieldArmed).toBe(true);

    s = { ...s, tagCooldownMs: 0 };
    s = tagDash(s);
    expect(s.activeSlot).toBe(0);
    expect(s.burstKind).toBe("blitz");
  });

  it("blitz smashes obstacles for bonus points, while unshielded hits cost a heart until game over", () => {
    let s = newDashState({ startSlot: 0, easy: false });
    // Place an obstacle right in front of the runner during blitz burst.
    s = {
      ...s,
      burstKind: "blitz",
      burstMs: 2000,
      obstacles: [{ id: 1, x: DASH_RUNNER_X + 2, w: 7, h: 10, kind: 0 }],
    };
    s = tickDash(s, 80, () => 0.99);
    expect(s.hearts).toBe(3);
    expect(s.obstacles).toHaveLength(0);
    expect(s.rawScore).toBeGreaterThanOrEqual(25);

    // Without burst or shield, three hits trigger oops invulnerability and eventually game over.
    for (let hit = 1; hit <= 3; hit++) {
      s = {
        ...s,
        burstKind: null,
        burstMs: 0,
        shieldArmed: false,
        hurtMs: 0,
        y: DASH_GROUND_Y,
        obstacles: [
          { id: 10 + hit, x: DASH_RUNNER_X + 1, w: 7, h: 11, kind: 0 },
        ],
      };
      s = tickDash(s, 60, () => 0.99);
      expect(s.hearts).toBe(3 - hit);
      if (hit < 3) {
        expect(s.hurtMs).toBeGreaterThan(0);
        expect(s.over).toBe(false);
      } else {
        expect(s.over).toBe(true);
      }
    }
  });

  it("magnet pulls nearby stars in, high-five tokens trigger a free tag, and Easy scores half", () => {
    let s = newDashState({ startSlot: 1, easy: true });
    s = {
      ...s,
      burstKind: "magnet",
      burstMs: 2500,
      items: [
        {
          id: 1,
          x: DASH_RUNNER_X + 18,
          y: DASH_GROUND_Y - 22,
          kind: "themed",
          slot: 1,
        },
        {
          id: 2,
          x: DASH_RUNNER_X + 26,
          y: DASH_GROUND_Y - 6,
          kind: "highfive",
          slot: 0,
        },
      ],
    };
    for (let i = 0; i < 14; i++) s = tickDash(s, 40, () => 0.99);
    // High-five rotated activeSlot from 1 -> 2, and magnet pulled the themed item in.
    expect(s.activeSlot).toBe(2);
    expect(s.items.filter((it) => it.id <= 2)).toHaveLength(0);
    expect(s.rawScore).toBeGreaterThanOrEqual(45);

    const normalEquivalent = dashFinalScore({ ...s, easy: false });
    const easyScore = dashFinalScore(s);
    expect(easyScore).toBe(Math.ceil(normalEquivalent / 2));
  });

  describe("invincible for 5 seconds after a hero swap", () => {
    // A magnet burst does not smash obstacles, so any protection seen here comes from
    // the swap itself, not from a burst power.
    const obstacleAhead = (id: number) => [
      { id, x: DASH_RUNNER_X + 1, w: 7, h: 11, kind: 0 as const },
    ];

    it("lasts exactly 5 seconds", () => {
      expect(DASH_SWAP_INVINCIBLE_MS).toBe(5000);
    });

    it("TAG makes the new hero invincible, so an obstacle costs no heart", () => {
      let s = tagDash(newDashState({ startSlot: 0 }));
      expect(s.invincibleMs).toBe(5000);
      s = { ...s, burstKind: null, burstMs: 0, obstacles: obstacleAhead(1) };
      s = tickDash(s, 60, () => 0.99);
      expect(s.hearts).toBe(3);
      expect(s.hurtMs).toBe(0);
      expect(s.invincibleMs).toBe(DASH_SWAP_INVINCIBLE_MS - 60);
    });

    it("still protects after the 3.2 s burst ends, and wears off at 5 s", () => {
      let s = tagDash(newDashState({ startSlot: 0 }));
      s = { ...s, obstacles: [] };
      // 4.5 s in: burst is over, invincibility is not.
      for (let i = 0; i < 45; i++)
        s = { ...tickDash(s, 100, () => 0.99), obstacles: [] };
      expect(s.burstKind).toBeNull();
      expect(s.invincibleMs).toBeGreaterThan(0);
      s = tickDash(
        { ...s, y: DASH_GROUND_Y, obstacles: obstacleAhead(2) },
        60,
        () => 0.99,
      );
      expect(s.hearts).toBe(3);

      // Past 5 s, a hit costs a heart again.
      for (let i = 0; i < 6; i++)
        s = { ...tickDash(s, 100, () => 0.99), obstacles: [] };
      expect(s.invincibleMs).toBe(0);
      s = tickDash(
        { ...s, y: DASH_GROUND_Y, obstacles: obstacleAhead(3) },
        60,
        () => 0.99,
      );
      expect(s.hearts).toBe(2);
    });

    it("a High-Five badge swap also gives 5 seconds of invincibility", () => {
      let s = newDashState({ startSlot: 0 });
      s = {
        ...s,
        items: [
          {
            id: 1,
            x: DASH_RUNNER_X,
            y: DASH_GROUND_Y - 7.5,
            kind: "highfive",
            slot: 1,
          },
        ],
      };
      s = tickDash(s, 20, () => 0.99);
      expect(s.activeSlot).toBe(1);
      expect(s.invincibleMs).toBe(5000);
    });

    it("a new game starts without invincibility", () => {
      expect(newDashState().invincibleMs).toBe(0);
    });
  });
  describe("hand-off pause when 2 or more kids take turns", () => {
    const highFiveHere = {
      id: 1,
      x: DASH_RUNNER_X,
      y: DASH_GROUND_Y - 7.5,
      kind: "highfive" as const,
      slot: 1 as const,
    };

    it("the rotation is the picked kids in slot order, or all 3 heroes for a solo kid", () => {
      expect(dashRotation([2, 0])).toEqual([0, 2]);
      expect(dashRotation([1, 2, 0, 1])).toEqual([0, 1, 2]);
      expect(dashRotation([1])).toEqual([0, 1, 2]);
      expect(dashRotation([])).toEqual([0, 1, 2]);
      expect(newDashState({ players: [2, 1] }).rotation).toEqual([1, 2]);
    });

    it("forces a 3 second pause", () => {
      expect(DASH_HANDOFF_PAUSE_MS).toBe(3000);
    });

    it("a solo run keeps today's game: swaps cycle all 3 heroes with no pause", () => {
      let s = newDashState({ startSlot: 0, players: [0] });
      expect(nextDashSlot(s)).toBe(1);
      s = tagDash(s);
      expect(s.activeSlot).toBe(1);
      expect(s.awaitingGo).toBe(false);
      expect(newDashState().awaitingGo).toBe(false);
    });

    it("swaps cycle only through the kids who are playing", () => {
      let s = newDashState({ startSlot: 0, players: [0, 2] });
      expect(nextDashSlot(s)).toBe(2);
      s = resumeDash(tickDash(tagDash(s), DASH_HANDOFF_PAUSE_MS, () => 0.99));
      expect(s.activeSlot).toBe(2);
      expect(nextDashSlot(s)).toBe(0);
    });

    it("starts on the playing member's hero, or the first picked kid if they are not playing", () => {
      expect(newDashState({ startSlot: 2, players: [1, 2] }).activeSlot).toBe(
        2,
      );
      expect(newDashState({ startSlot: 0, players: [1, 2] }).activeSlot).toBe(
        1,
      );
    });

    it("TAG pauses the run: nothing moves, jump and TAG do nothing, only the countdown runs", () => {
      let s = newDashState({ startSlot: 0, players: [0, 1] });
      s = tickDash(s, 500, () => 0.99);
      s = tagDash(s);
      expect(s.awaitingGo).toBe(true);
      expect(s.handoffMs).toBe(DASH_HANDOFF_PAUSE_MS);
      const frozen = {
        ...s,
        obstacles: [{ id: 99, x: 80, w: 7, h: 11, kind: 0 as const }],
      };

      const after = tickDash(frozen, 1000, () => 0.99);
      expect(after.handoffMs).toBe(DASH_HANDOFF_PAUSE_MS - 1000);
      expect(after.distance).toBe(frozen.distance);
      expect(after.elapsedMs).toBe(frozen.elapsedMs);
      expect(after.obstacles[0].x).toBe(80);
      expect(after.burstMs).toBe(frozen.burstMs);
      expect(after.invincibleMs).toBe(DASH_SWAP_INVINCIBLE_MS);

      expect(jumpDash(after).jumpsUsed).toBe(after.jumpsUsed);
      expect(tagDash({ ...after, tagCooldownMs: 0 }).activeSlot).toBe(
        after.activeSlot,
      );
    });

    it("Go does nothing until the 3 seconds are up, then resumes the run", () => {
      let s = tagDash(newDashState({ startSlot: 0, players: [0, 1] }));
      s = tickDash(s, DASH_HANDOFF_PAUSE_MS - 1, () => 0.99);
      expect(resumeDash(s).awaitingGo).toBe(true);
      s = tickDash(s, 1, () => 0.99);
      expect(s.handoffMs).toBe(0);
      s = resumeDash(s);
      expect(s.awaitingGo).toBe(false);
      const moved = tickDash(s, 100, () => 0.99);
      expect(moved.distance).toBeGreaterThan(s.distance);
    });

    it("a High-Five badge hands over with the same pause, to the next playing kid", () => {
      let s = newDashState({ startSlot: 0, players: [0, 2] });
      s = tickDash({ ...s, items: [highFiveHere] }, 20, () => 0.99);
      expect(s.activeSlot).toBe(2);
      expect(s.awaitingGo).toBe(true);
      expect(s.handoffMs).toBe(DASH_HANDOFF_PAUSE_MS);
    });

    it("a solo High-Five swaps without a pause", () => {
      let s = newDashState({ startSlot: 0, players: [0] });
      s = tickDash({ ...s, items: [highFiveHere] }, 20, () => 0.99);
      expect(s.activeSlot).toBe(1);
      expect(s.awaitingGo).toBe(false);
    });
  });
});
