/**
 * Pupduku: a square board split into coloured patches, one patch per row. Place one
 * puppy in every row, every column and every patch, and no two puppies may touch, not
 * even at a corner. (The classic "Star Battle" puzzle with one star each; the user asked
 * for it with puppies, 2026-12-10.) Pure functions; the board is indexed [row][column].
 */

/** A puzzle: which patch each square belongs to, and its one answer. */
export interface Puzzle {
  size: number;
  /** Patch number (0 to size - 1) of each square. */
  regions: number[][];
  /** The answer: the puppy's column in each row. */
  solution: number[];
}

/** What the player has put on a square. */
export type Mark = "empty" | "cross" | "pup";
export type Marks = Mark[][];

/** How many tries the maker gets before it starts over with new puppies. */
const GROW_TRIES = 60;

const SIDES: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function shuffled<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** One puppy per row and column, none touching: the answer the patches are grown around. */
function placePuppies(size: number, rng: () => number): number[] {
  const columns: number[] = [];
  const used = new Set<number>();
  const place = (row: number): boolean => {
    if (row === size) return true;
    for (const c of shuffled([...Array(size).keys()], rng)) {
      if (used.has(c)) continue;
      if (row > 0 && Math.abs(columns[row - 1] - c) <= 1) continue;
      columns[row] = c;
      used.add(c);
      if (place(row + 1)) return true;
      used.delete(c);
    }
    return false;
  };
  place(0);
  return columns;
}

/** Patches grown outwards from each puppy, a random square at a time, until all are taken. */
function growRegions(
  size: number,
  solution: number[],
  rng: () => number,
): number[][] {
  const regions = Array.from({ length: size }, () =>
    Array<number>(size).fill(-1),
  );
  solution.forEach((c, r) => {
    regions[r][c] = r;
  });
  let left = size * size - size;
  while (left > 0) {
    // Every free square next to a patch, with the patch it would join.
    const edges: Array<[number, number, number]> = [];
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) {
        if (regions[r][c] !== -1) continue;
        for (const [dr, dc] of SIDES) {
          const region = regions[r + dr]?.[c + dc];
          if (region !== undefined && region !== -1) edges.push([r, c, region]);
        }
      }
    const [r, c, region] = edges[Math.floor(rng() * edges.length)];
    regions[r][c] = region;
    left--;
  }
  return regions;
}

/**
 * How many answers the puzzle has, counting no further than `limit`: a maker only needs
 * to know whether it is exactly one.
 */
export function countSolutions(
  puzzle: Pick<Puzzle, "size" | "regions">,
  limit = 2,
): number {
  const { size, regions } = puzzle;
  const usedColumn = Array<boolean>(size).fill(false);
  const usedRegion = Array<boolean>(size).fill(false);
  let found = 0;
  const solve = (row: number, previous: number) => {
    if (found >= limit) return;
    if (row === size) {
      found++;
      return;
    }
    for (let c = 0; c < size; c++) {
      const region = regions[row][c];
      if (usedColumn[c] || usedRegion[region]) continue;
      if (row > 0 && Math.abs(previous - c) <= 1) continue;
      usedColumn[c] = true;
      usedRegion[region] = true;
      solve(row + 1, c);
      usedColumn[c] = false;
      usedRegion[region] = false;
    }
  };
  solve(0, -10);
  return found;
}

/**
 * A new puzzle with exactly one answer. Patches are regrown around the same puppies until
 * only that answer fits; now and then new puppies are placed too. Sizes 5 to 8 come back
 * in a few milliseconds.
 */
export function newPupdukuPuzzle(
  size: number,
  rng: () => number = Math.random,
): Puzzle {
  if (size < 5 || size > 10) {
    throw new Error(`Pupduku boards are 5 to 10 squares wide, not ${size}.`);
  }
  for (;;) {
    const solution = placePuppies(size, rng);
    for (let tries = 0; tries < GROW_TRIES; tries++) {
      const regions = growRegions(size, solution, rng);
      if (countSolutions({ size, regions }) === 1) {
        return { size, regions, solution };
      }
    }
  }
}

/** A board with nothing on it yet. */
export function emptyMarks(size: number): Marks {
  return Array.from({ length: size }, () => Array<Mark>(size).fill("empty"));
}

const NEXT: Record<Mark, Mark> = { empty: "cross", cross: "pup", pup: "empty" };

/** The board after a tap: empty, then a cross (no puppy here), then a puppy, then empty. */
export function cycleCell(marks: Marks, row: number, col: number): Marks {
  return marks.map((line, r) =>
    r === row ? line.map((m, c) => (c === col ? NEXT[m] : m)) : line,
  );
}

function puppiesOf(marks: Marks): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  marks.forEach((line, r) => {
    line.forEach((m, c) => {
      if (m === "pup") out.push([r, c]);
    });
  });
  return out;
}

/**
 * The puppies that break a rule, as "row,col" keys: two in one row, column or patch, or
 * two touching (corners too).
 */
export function clashes(puzzle: Puzzle, marks: Marks): Set<string> {
  const puppies = puppiesOf(marks);
  const out = new Set<string>();
  for (let i = 0; i < puppies.length; i++)
    for (let j = i + 1; j < puppies.length; j++) {
      const [r1, c1] = puppies[i];
      const [r2, c2] = puppies[j];
      const touching = Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1;
      if (
        r1 === r2 ||
        c1 === c2 ||
        touching ||
        puzzle.regions[r1][c1] === puzzle.regions[r2][c2]
      ) {
        out.add(`${r1},${c1}`);
        out.add(`${r2},${c2}`);
      }
    }
  return out;
}

/**
 * Solved: a puppy in every row and nothing clashing. That is the same as matching the
 * answer, because the puzzle has only one.
 */
export function isSolved(puzzle: Puzzle, marks: Marks): boolean {
  return (
    puppiesOf(marks).length === puzzle.size && clashes(puzzle, marks).size === 0
  );
}

/**
 * The leaderboard score for a solve: bigger boards are worth more, and every second
 * taken costs a point, down to a floor of ten points per row.
 */
export function scoreFor(size: number, seconds: number): number {
  return Math.max(size * 10, size * size * 20 - Math.floor(seconds));
}
