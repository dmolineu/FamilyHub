import { describe, expect, it } from "vitest";
import { COLS, drop, emptyGrid, hubMove, winner } from "./four-in-a-row";

describe("Four in a Row", () => {
  it("drops a disc to the lowest free row and refuses a full column", () => {
    let grid = emptyGrid();
    grid = drop(grid, 3, 1)!;
    grid = drop(grid, 3, 2)!;
    expect(grid[5][3]).toBe(1);
    expect(grid[4][3]).toBe(2);
    let full = emptyGrid();
    for (let i = 0; i < 6; i++) full = drop(full, 0, 1)!;
    expect(drop(full, 0, 2)).toBeNull();
  });

  it("finds four in a row across, down and on both diagonals", () => {
    let across = emptyGrid();
    for (const c of [0, 1, 2, 3]) across = drop(across, c, 1)!;
    expect(winner(across)).toBe(1);

    let down = emptyGrid();
    for (let i = 0; i < 4; i++) down = drop(down, 6, 2)!;
    expect(winner(down)).toBe(2);

    let diag = emptyGrid();
    const moves: Array<[number, 1 | 2]> = [
      [0, 1],
      [1, 2],
      [1, 1],
      [2, 2],
      [2, 2],
      [2, 1],
      [3, 2],
      [3, 2],
      [3, 2],
      [3, 1],
    ];
    for (const [c, p] of moves) diag = drop(diag, c, p)!;
    expect(winner(diag)).toBe(1);
    expect(winner(emptyGrid())).toBeNull();
  });

  it("the hub takes a win when it has one, and blocks yours otherwise", () => {
    let grid = emptyGrid();
    for (const c of [0, 1, 2]) grid = drop(grid, c, 2)!;
    expect(hubMove(grid, 2, () => 0)).toBe(3);

    let block = emptyGrid();
    for (const c of [4, 5, 6]) block = drop(block, c, 1)!;
    expect(hubMove(block, 2, () => 0)).toBe(3);
  });

  it("always picks a column with room", () => {
    const grid = emptyGrid();
    const column = hubMove(grid, 2, Math.random);
    expect(column).toBeGreaterThanOrEqual(0);
    expect(column).toBeLessThan(COLS);
  });
});
