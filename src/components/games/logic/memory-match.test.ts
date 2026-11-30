import { describe, expect, it } from "vitest";
import { flip, isWon, newMemoryGame } from "./memory-match";

/** A predictable "random" so tests know where every pair is. */
const noShuffle = () => 0.999;

describe("Memory Match", () => {
  it("deals each picture twice, face down", () => {
    const game = newMemoryGame(["🐶", "🐱", "🦊"], noShuffle);
    expect(game.cards).toHaveLength(6);
    expect(game.cards.every((c) => !c.faceUp && !c.matched)).toBe(true);
    for (const face of ["🐶", "🐱", "🦊"]) {
      expect(game.cards.filter((c) => c.face === face)).toHaveLength(2);
    }
  });

  it("keeps a matching pair face up and counts the turn", () => {
    let game = newMemoryGame(["🐶", "🐱"], noShuffle);
    const [a, b] = game.cards
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.face === "🐶")
      .map(({ i }) => i);
    game = flip(game, a);
    game = flip(game, b);
    expect(game.cards[a].matched && game.cards[b].matched).toBe(true);
    expect(game.turns).toBe(1);
  });

  it("turns a mismatch back over on the next tap, and ignores taps on open cards", () => {
    let game = newMemoryGame(["🐶", "🐱"], noShuffle);
    const dog = game.cards.findIndex((c) => c.face === "🐶");
    const cat = game.cards.findIndex((c) => c.face === "🐱");
    game = flip(game, dog);
    expect(flip(game, dog)).toBe(game);
    game = flip(game, cat);
    expect(game.cards[dog].faceUp && game.cards[cat].faceUp).toBe(true);
    const otherCat = game.cards.findIndex(
      (c, i) => c.face === "🐱" && i !== cat,
    );
    game = flip(game, otherCat);
    expect(game.cards[dog].faceUp).toBe(false);
    expect(game.cards[cat].faceUp).toBe(false);
    expect(game.cards[otherCat].faceUp).toBe(true);
  });

  it("is won when every pair is found", () => {
    let game = newMemoryGame(["🐶"], noShuffle);
    game = flip(flip(game, 0), 1);
    expect(isWon(game)).toBe(true);
  });
});
