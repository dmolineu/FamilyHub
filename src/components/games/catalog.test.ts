import { describe, expect, it } from "vitest";
import { HUB_GAMES } from "./catalog";

describe("HUB_GAMES order", () => {
  it("lists the family's own hero games first, the newest co-op games right after", () => {
    expect(HUB_GAMES.slice(0, 6).map((g) => g.id)).toEqual([
      "tag-team-dash",
      "treasure-drop",
      "castle-keep",
      "rainbow-bridge",
      "pancake-rush",
      "garden-grow",
    ]);
  });

  it("keeps a leaderboard score for the co-op games", () => {
    for (const id of [
      "castle-keep",
      "rainbow-bridge",
      "pancake-rush",
      "garden-grow",
    ]) {
      const game = HUB_GAMES.find((g) => g.id === id);
      expect(game).toMatchObject({ scored: true, hasSound: true });
    }
  });

  it("has the family quiz next, with no place on the leaderboard", () => {
    // Everybody's stars are shown at the end; one score can't stand for three players.
    expect(HUB_GAMES[6]).toMatchObject({
      id: "trivia-trio",
      scored: false,
      hasSound: true,
    });
  });

  it("still lists every game exactly once", () => {
    const ids = HUB_GAMES.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(16);
  });
});
