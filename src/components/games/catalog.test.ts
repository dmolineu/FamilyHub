import { describe, expect, it } from "vitest";
import { HUB_GAMES } from "./catalog";

describe("HUB_GAMES order", () => {
  it("lists the family's own hero games first, the newest co-op games right after", () => {
    expect(HUB_GAMES.slice(0, 3).map((g) => g.id)).toEqual([
      "tag-team-dash",
      "treasure-drop",
      "castle-keep",
    ]);
  });

  it("keeps a leaderboard score for Castle Keep", () => {
    const keep = HUB_GAMES.find((g) => g.id === "castle-keep");
    expect(keep).toMatchObject({ scored: true, hasSound: true });
  });

  it("still lists every game exactly once", () => {
    const ids = HUB_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(12);
  });
});
