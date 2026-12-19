/**
 * Pupdoku: a square board split into coloured patches, one patch per row. Place one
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
    throw new Error(`Pupdoku boards are 5 to 10 squares wide, not ${size}.`);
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

/** A row, column or colour patch: the groups that each need one puppy. */
interface Unit {
  kind: "row" | "column" | "colour";
  index: number;
  squares: Array<[number, number]>;
}

function unitsOf(size: number, regions: number[][]): Unit[] {
  const units: Unit[] = [];
  const all = [...Array(size).keys()];
  for (let i = 0; i < size; i++) {
    units.push({ kind: "row", index: i, squares: all.map((c) => [i, c]) });
    units.push({ kind: "column", index: i, squares: all.map((r) => [r, i]) });
  }
  for (let i = 0; i < size; i++) {
    const patch: Array<[number, number]> = [];
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++)
        if (regions[r][c] === i) patch.push([r, c]);
    units.push({ kind: "colour", index: i, squares: patch });
  }
  return units;
}

/**
 * The step-by-step bookkeeping: which squares are still open once some puppies are in.
 * A puppy rules out its row, column, colour and the eight squares around it.
 */
function stepBoard(size: number, regions: number[][]) {
  const open = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(true),
  );
  const pups = new Set<string>();
  const put = (row: number, col: number) => {
    pups.add(`${row},${col}`);
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) {
        const near = Math.abs(r - row) <= 1 && Math.abs(c - col) <= 1;
        const same =
          r === row || c === col || regions[r][c] === regions[row][col];
        if ((near || same) && !(r === row && c === col)) open[r][c] = false;
      }
  };
  /** The unit's open squares, or null when it already has its puppy. */
  const openIn = (unit: Unit) =>
    unit.squares.some(([r, c]) => pups.has(`${r},${c}`))
      ? null
      : unit.squares.filter(([r, c]) => open[r][c]);
  return { pups, put, openIn };
}

/**
 * How far the one-step-at-a-time way gets: put a puppy wherever a row, a column or a
 * colour has just one open square left, then rule out its row, column, colour and the
 * eight squares around it; repeat. Returns the puppies placed, or -1 when a row, column
 * or colour runs out of squares (the patches can't be right).
 */
function stepByStepPuppies(size: number, regions: number[][]): number {
  const units = unitsOf(size, regions);
  const board = stepBoard(size, regions);
  for (;;) {
    let placed = false;
    for (const unit of units) {
      const left = board.openIn(unit);
      if (left === null) continue;
      if (left.length === 0) return -1;
      if (left.length === 1) {
        board.put(left[0][0], left[0][1]);
        placed = true;
      }
    }
    if (!placed || board.pups.size === size) return board.pups.size;
  }
}

/**
 * What the Hint button shows (easy mode, user 2026-12-10): the row, column or colour
 * that has just one square left (`squares` is the whole group; `answer` is the square,
 * kept for tests, never shown), or a puppy that can't be right.
 */
export type Hint =
  | {
      kind: Unit["kind"];
      index: number;
      squares: Array<[number, number]>;
      answer: [number, number];
    }
  | { kind: "wrong"; squares: Array<[number, number]> }
  | {
      kind: "spot";
      squares: Array<[number, number]>;
      answer: [number, number];
    };

/**
 * The next hint for the board as the player has it. Their crosses are ignored (they may
 * be wrong); only their puppies count. First flags a wrong puppy, then looks for a forced
 * single-square row/column/colour, and finally falls back to revealing one unplaced
 * puppy square on puzzles with no forced single-square step. Null when already solved.
 */
export function nextHint(puzzle: Puzzle, marks: Marks): Hint | null {
  const mine = puppiesOf(marks);
  const wrong = mine.find(([r, c]) => puzzle.solution[r] !== c);
  if (wrong) return { kind: "wrong", squares: [wrong] };
  const board = stepBoard(puzzle.size, puzzle.regions);
  for (const [r, c] of mine) board.put(r, c);
  for (const unit of unitsOf(puzzle.size, puzzle.regions)) {
    const left = board.openIn(unit);
    if (left?.length === 1) {
      return { ...unit, answer: left[0] };
    }
  }
  const placedRows = new Set(mine.map(([r]) => r));
  for (let r = 0; r < puzzle.size; r++) {
    if (!placedRows.has(r)) {
      const target: [number, number] = [r, puzzle.solution[r]];
      return { kind: "spot", squares: [target], answer: target };
    }
  }
  return null;
}

/**
 * True when the puzzle can be solved one step at a time: at every point some row, column
 * or colour has just one square left (easy mode, user 2026-12-10). Every step is forced,
 * so such a puzzle also has exactly one answer.
 */
export function solvesStepByStep(
  puzzle: Pick<Puzzle, "size" | "regions">,
): boolean {
  return stepByStepPuppies(puzzle.size, puzzle.regions) === puzzle.size;
}

/** How many reshaping moves an easy puzzle gets before starting over. */
const EASY_MOVES = 4000;

/** True when the patch is still one piece. */
function patchInOnePiece(regions: number[][], patch: number): boolean {
  const size = regions.length;
  let first: [number, number] | null = null;
  let count = 0;
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (regions[r][c] === patch) {
        count++;
        first ??= [r, c];
      }
  if (!first) return false;
  const seen = new Set([`${first[0]},${first[1]}`]);
  const queue = [first];
  while (queue.length) {
    const [r, c] = queue.pop() as [number, number];
    for (const [dr, dc] of SIDES) {
      const key = `${r + dr},${c + dc}`;
      if (regions[r + dr]?.[c + dc] === patch && !seen.has(key)) {
        seen.add(key);
        queue.push([r + dr, c + dc]);
      }
    }
  }
  return seen.size === count;
}

/**
 * An easy puzzle: one that goes one step at a time ({@link solvesStepByStep}). Random
 * patches almost never do on bigger boards (none in 3000 at 8 x 8), so the patches are
 * reshaped a square at a time, keeping each change that lets the step-by-step way place
 * as many puppies or more, until it places them all. Sizes 5 to 8 take well under a
 * second.
 */
export function newEasyPupdukuPuzzle(
  size: number,
  rng: () => number = Math.random,
): Puzzle {
  if (size < 5 || size > 8) {
    throw new Error(
      `Easy Pupdoku boards are 5 to 8 squares wide, not ${size}.`,
    );
  }
  for (;;) {
    const solution = placePuppies(size, rng);
    const regions = growRegions(size, solution, rng);
    let best = stepByStepPuppies(size, regions);
    for (let move = 0; move < EASY_MOVES && best < size; move++) {
      const r = Math.floor(rng() * size);
      const c = Math.floor(rng() * size);
      // A puppy's own square stays in its patch.
      if (solution[r] === c) continue;
      const others = SIDES.map(([dr, dc]) => regions[r + dr]?.[c + dc]).filter(
        (p): p is number => p !== undefined && p !== regions[r][c],
      );
      if (others.length === 0) continue;
      const was = regions[r][c];
      regions[r][c] = others[Math.floor(rng() * others.length)];
      const now = patchInOnePiece(regions, was)
        ? stepByStepPuppies(size, regions)
        : -1;
      if (now >= best) best = now;
      else regions[r][c] = was;
    }
    if (best === size) return { size, regions, solution };
  }
}

/** A board with nothing on it yet. */
export function emptyMarks(size: number): Marks {
  return Array.from({ length: size }, () => Array<Mark>(size).fill("empty"));
}

/** A board filled with the puzzle's solution puppies. */
export function solutionMarks(puzzle: Puzzle): Marks {
  const marks = emptyMarks(puzzle.size);
  puzzle.solution.forEach((c, r) => {
    marks[r][c] = "pup";
  });
  return marks;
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
 * taken costs a point, down to a floor of ten points per row. An easy puzzle's is half.
 */
export function scoreFor(size: number, seconds: number, easy = false): number {
  const score = Math.max(size * 10, size * size * 20 - Math.floor(seconds));
  // Easy puzzles go much faster, so they count half on the shared leaderboard.
  return easy ? Math.round(score / 2) : score;
}
