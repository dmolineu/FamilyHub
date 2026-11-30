import { describe, expect, it } from "vitest";
import { canMove, move, newSlideGame, spawn } from "./slide-merge";

const B = (rows: number[][]) => rows;

describe("Slide & Merge", () => {
  it("slides tiles and merges equal neighbours once per move, scoring the merges", () => {
    const result = move(
      B([
        [2, 2, 2, 2],
        [4, 0, 4, 8],
        [0, 0, 0, 2],
        [2, 0, 0, 0],
      ]),
      "left",
    );
    expect(result.board).toEqual([
      [4, 4, 0, 0],
      [8, 8, 0, 0],
      [2, 0, 0, 0],
      [2, 0, 0, 0],
    ]);
    expect(result.gained).toBe(4 + 4 + 8);
    expect(result.moved).toBe(true);
  });

  it("moves the other three ways too", () => {
    const start = B([
      [2, 0, 0, 2],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [2, 0, 0, 0],
    ]);
    expect(move(start, "right").board[0]).toEqual([0, 0, 0, 4]);
    expect(move(start, "down").board.map((r) => r[0])).toEqual([0, 0, 0, 4]);
    expect(move(start, "up").board.map((r) => r[0])).toEqual([4, 0, 0, 0]);
  });

  it("reports no move when nothing can slide that way", () => {
    expect(
      move(
        B([
          [2, 4, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 0],
        ]),
        "left",
      ).moved,
    ).toBe(false);
  });

  it("drops a new 2 or 4 into an empty square", () => {
    const board = spawn(
      B([
        [2, 4, 2, 4],
        [4, 2, 4, 2],
        [2, 4, 2, 4],
        [4, 2, 4, 0],
      ]),
      () => 0,
    );
    expect(board[3][3] === 2 || board[3][3] === 4).toBe(true);
  });

  it("starts with two tiles and ends when no move is left", () => {
    const fresh = newSlideGame(() => 0.5);
    expect(fresh.flat().filter((v) => v > 0)).toHaveLength(2);
    expect(
      canMove(
        B([
          [2, 4, 2, 4],
          [4, 2, 4, 2],
          [2, 4, 2, 4],
          [4, 2, 4, 2],
        ]),
      ),
    ).toBe(false);
    expect(
      canMove(
        B([
          [2, 2, 4, 8],
          [4, 8, 2, 4],
          [2, 4, 8, 2],
          [4, 2, 4, 8],
        ]),
      ),
    ).toBe(true);
  });
});
