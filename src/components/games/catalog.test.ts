import { describe, expect, it } from "vitest";
import { HUB_GAMES } from "./catalog";

describe("HUB_GAMES order", () => {
  it("lists the two custom hero games first", () => {
    expect(HUB_GAMES.slice(0, 2).map((g) => g.id)).toEqual([
      "tag-team-dash",
      "treasure-drop",
    ]);
  });

  it("still lists every game exactly once", () => {
    const ids = HUB_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(11);
  });
});
