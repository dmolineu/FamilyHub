import { describe, expect, it } from "vitest";
import {
  clashes,
  countSolutions,
  cycleCell,
  emptyMarks,
  isSolved,
  newEasyPupdukuPuzzle,
  newPupdukuPuzzle,
  nextHint,
  type Puzzle,
  scoreFor,
  solvesStepByStep,
} from "./pupduku";

/** A small seeded random source, so each puzzle in a test is the same every run. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** True when every cell of the region can reach every other through side neighbours. */
function isConnected(puzzle: Puzzle, region: number): boolean {
  const { size, regions } = puzzle;
  const cells: Array<[number, number]> = [];
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (regions[r][c] === region) cells.push([r, c]);
  const seen = new Set([`${cells[0][0]},${cells[0][1]}`]);
  const queue = [cells[0]];
  while (queue.length) {
    const [r, c] = queue.shift() as [number, number];
    for (const [dr, dc] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nr = r + dr;
      const nc = c + dc;
      const key = `${nr},${nc}`;
      if (regions[nr]?.[nc] === region && !seen.has(key)) {
        seen.add(key);
        queue.push([nr, nc]);
      }
    }
  }
  return seen.size === cells.length;
}

/** A 5 x 5 puzzle drawn by hand: its one answer is the puppies at (0,0) (1,2) (2,4) (3,1) (4,3). */
const HAND: Puzzle = {
  size: 5,
  regions: [
    [0, 0, 1, 1, 1],
    [1, 1, 1, 1, 2],
    [1, 1, 1, 1, 2],
    [1, 3, 1, 1, 1],
    [1, 3, 3, 4, 1],
  ],
  solution: [0, 2, 4, 1, 3],
};

/**
 * A 5 x 5 puzzle that goes one step at a time: patch 3 is a single square, and after
 * each puppy some row, column or colour has just one square left.
 */
const STEPS: Puzzle = {
  size: 5,
  regions: [
    [0, 0, 0, 0, 0],
    [0, 2, 0, 0, 1],
    [2, 2, 1, 1, 1],
    [2, 2, 2, 3, 1],
    [2, 4, 4, 1, 1],
  ],
  solution: [2, 4, 0, 3, 1],
};

/**
 * The board from the user's photo (2026-12-10): one answer, but after the yellow puppy
 * no row, column or colour is down to one square; it takes thinking ahead.
 */
const NEEDS_THINKING: Puzzle = {
  size: 5,
  regions: [
    [0, 0, 0, 0, 1],
    [0, 0, 0, 2, 2],
    [3, 3, 0, 2, 2],
    [4, 4, 2, 2, 2],
    [4, 4, 2, 2, 2],
  ],
  solution: [4, 2, 0, 3, 1],
};

function withPuppies(size: number, puppies: Array<[number, number]>) {
  const marks = emptyMarks(size);
  for (const [r, c] of puppies) marks[r][c] = "pup";
  return marks;
}

describe("Pupdoku puzzles", () => {
  it.each([5, 6, 7, 8])(
    "makes %i x %i puzzles with one connected patch per puppy and exactly one answer",
    (size) => {
      for (let seed = 1; seed <= 6; seed++) {
        const puzzle = newPupdukuPuzzle(size, seeded(seed * 97 + size));
        expect(puzzle.size).toBe(size);
        // The answer: one puppy per row and per column, none touching.
        expect(new Set(puzzle.solution).size).toBe(size);
        for (let r = 1; r < size; r++)
          expect(
            Math.abs(puzzle.solution[r] - puzzle.solution[r - 1]),
          ).toBeGreaterThan(1);
        // One puppy in each patch, and each patch in one piece.
        const patchOfPuppy = puzzle.solution.map(
          (c, r) => puzzle.regions[r][c],
        );
        expect(new Set(patchOfPuppy).size).toBe(size);
        for (let region = 0; region < size; region++)
          expect(isConnected(puzzle, region)).toBe(true);
        expect(countSolutions(puzzle)).toBe(1);
      }
    },
  );

  it("tells a one-step-at-a-time puzzle from one that needs thinking ahead", () => {
    expect(countSolutions(STEPS)).toBe(1);
    expect(solvesStepByStep(STEPS)).toBe(true);
    expect(countSolutions(NEEDS_THINKING)).toBe(1);
    expect(solvesStepByStep(NEEDS_THINKING)).toBe(false);
  });

  it.each([5, 6, 7, 8])(
    "makes easy %i-wide puzzles that go one step at a time, with one answer",
    (size) => {
      for (let seed = 1; seed <= 4; seed++) {
        const puzzle = newEasyPupdukuPuzzle(size, seeded(seed * 31 + size));
        expect(puzzle.size).toBe(size);
        expect(solvesStepByStep(puzzle)).toBe(true);
        expect(countSolutions(puzzle)).toBe(1);
        const patchOfPuppy = puzzle.solution.map(
          (c, r) => puzzle.regions[r][c],
        );
        expect(new Set(patchOfPuppy).size).toBe(size);
        for (let region = 0; region < size; region++)
          expect(isConnected(puzzle, region)).toBe(true);
      }
    },
  );

  it("counts the answers of a hand-drawn puzzle, and finds more when patches merge", () => {
    expect(countSolutions(HAND)).toBe(1);
    // Patch 3 and 4 joined: one colour fewer than rows, so no answer at all.
    const merged = {
      ...HAND,
      regions: HAND.regions.map((row) => row.map((v) => (v === 4 ? 3 : v))),
    };
    expect(countSolutions(merged)).toBe(0);
  });
});

describe("Pupdoku hints", () => {
  it("points at the colour, row or column with just one square left", () => {
    // Empty board: patch 3 is a single square.
    expect(nextHint(STEPS, emptyMarks(5))).toEqual({
      kind: "colour",
      index: 3,
      squares: [[3, 3]],
      answer: [3, 3],
    });
    // With that puppy in, patch 1 is down to (1,4): the rest of it touches the
    // puppy or shares its row or column.
    expect(nextHint(STEPS, withPuppies(5, [[3, 3]]))).toEqual({
      kind: "colour",
      index: 1,
      squares: [
        [1, 4],
        [2, 2],
        [2, 3],
        [2, 4],
        [3, 4],
        [4, 3],
        [4, 4],
      ],
      answer: [1, 4],
    });
    // Then column 2 is down to (0,2), which is in the answer.
    const third = nextHint(
      STEPS,
      withPuppies(5, [
        [3, 3],
        [1, 4],
      ]),
    );
    expect(third).toMatchObject({ kind: "column", index: 2, answer: [0, 2] });
    expect(STEPS.solution[0]).toBe(2);
  });

  it("ignores the player's crosses, even wrong ones", () => {
    const marks = emptyMarks(5);
    marks[3][3] = "cross";
    expect(nextHint(STEPS, marks)?.answer).toEqual([3, 3]);
  });

  it("points out a puppy that can't be right", () => {
    expect(nextHint(STEPS, withPuppies(5, [[0, 0]]))).toEqual({
      kind: "wrong",
      squares: [[0, 0]],
    });
  });

  it("falls back to an unplaced solution square when no group is forced, and returns null when solved", () => {
    const hint = nextHint(NEEDS_THINKING, withPuppies(5, [[0, 4]]));
    expect(hint).toEqual({
      kind: "spot",
      squares: [[1, NEEDS_THINKING.solution[1]]],
      answer: [1, NEEDS_THINKING.solution[1]],
    });
    expect(
      nextHint(
        STEPS,
        withPuppies(
          5,
          STEPS.solution.map((c, r) => [r, c] as [number, number]),
        ),
      ),
    ).toBeNull();
  });
});

describe("Pupdoku play", () => {
  it("a tap cycles a square from empty to a cross to a puppy and back", () => {
    let marks = emptyMarks(5);
    marks = cycleCell(marks, 1, 2);
    expect(marks[1][2]).toBe("cross");
    marks = cycleCell(marks, 1, 2);
    expect(marks[1][2]).toBe("pup");
    marks = cycleCell(marks, 1, 2);
    expect(marks[1][2]).toBe("empty");
  });

  it("does not change the board it was given", () => {
    const marks = emptyMarks(5);
    cycleCell(marks, 0, 0);
    expect(marks[0][0]).toBe("empty");
  });

  it("flags puppies sharing a row, a column or a patch, and puppies that touch", () => {
    // Same row.
    expect(
      clashes(
        HAND,
        withPuppies(5, [
          [0, 0],
          [0, 4],
        ]),
      ),
    ).toEqual(new Set(["0,0", "0,4"]));
    // Same column.
    expect(
      clashes(
        HAND,
        withPuppies(5, [
          [0, 3],
          [4, 3],
        ]),
      ),
    ).toEqual(new Set(["0,3", "4,3"]));
    // Touching corners.
    expect(
      clashes(
        HAND,
        withPuppies(5, [
          [0, 0],
          [1, 1],
        ]),
      ),
    ).toEqual(new Set(["0,0", "1,1"]));
    // Same patch (patch 1), though apart and in other rows and columns.
    expect(
      clashes(
        HAND,
        withPuppies(5, [
          [1, 3],
          [3, 4],
        ]),
      ),
    ).toEqual(new Set(["1,3", "3,4"]));
    // Apart, in different rows, columns and patches: fine.
    expect(
      clashes(
        HAND,
        withPuppies(5, [
          [0, 0],
          [1, 2],
        ]),
      ),
    ).toEqual(new Set());
  });

  it("is solved only with a puppy in every row and no clashes; crosses don't matter", () => {
    const answer: Array<[number, number]> = HAND.solution.map((c, r) => [r, c]);
    const solved = withPuppies(5, answer);
    solved[4][0] = "cross";
    expect(isSolved(HAND, solved)).toBe(true);
    expect(isSolved(HAND, withPuppies(5, answer.slice(0, 4)))).toBe(false);
    expect(
      isSolved(
        HAND,
        withPuppies(5, [...answer.slice(0, 4), [4, 0]] as Array<
          [number, number]
        >),
      ),
    ).toBe(false);
  });

  it("scores an easy puzzle half of the same solve on a normal one", () => {
    expect(scoreFor(6, 100, true)).toBe(Math.round(scoreFor(6, 100) / 2));
  });

  it("scores bigger boards higher and faster solves higher, never below a floor", () => {
    expect(scoreFor(5, 60)).toBe(440);
    expect(scoreFor(8, 300)).toBe(980);
    expect(scoreFor(5, 10)).toBeGreaterThan(scoreFor(5, 20));
    expect(scoreFor(6, 60)).toBeGreaterThan(scoreFor(5, 60));
    expect(scoreFor(5, 100_000)).toBe(50);
  });
});
