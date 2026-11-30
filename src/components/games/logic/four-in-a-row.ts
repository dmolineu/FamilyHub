/**
 * Four in a Row: two players drop discs into a 7-column, 6-row grid; four of one
 * colour in a line wins. Row 0 is the top. Pure functions, plus a simple computer
 * player for playing against the hub.
 */
export type Player = 1 | 2;
export type Cell = 0 | Player;
export type Grid = Cell[][];

export const ROWS = 6;
export const COLS = 7;

export function emptyGrid(): Grid {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(0));
}

/** The grid with a disc dropped into a column, or null when that column is full. */
export function drop(grid: Grid, column: number, player: Player): Grid | null {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (grid[row][column] === 0) {
      const next = grid.map((r) => [...r]);
      next[row][column] = player;
      return next;
    }
  }
  return null;
}

const LINES: Array<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** Who has four in a line, or null. */
export function winner(grid: Grid): Player | null {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = grid[r][c];
      if (p === 0) continue;
      for (const [dr, dc] of LINES) {
        let n = 1;
        while (n < 4) {
          const rr = r + dr * n;
          const cc = c + dc * n;
          if (
            rr < 0 ||
            rr >= ROWS ||
            cc < 0 ||
            cc >= COLS ||
            grid[rr][cc] !== p
          )
            break;
          n++;
        }
        if (n === 4) return p;
      }
    }
  }
  return null;
}

/** True when no column has room. */
export function isFull(grid: Grid): boolean {
  return grid[0].every((cell) => cell !== 0);
}

/**
 * The hub's move: win if it can, block a win if it must, avoid a column that lets the
 * other player win right on top of it, and otherwise lean towards the middle with a
 * little chance, so it is beatable by a careful kid.
 */
export function hubMove(grid: Grid, me: Player, rng: () => number): number {
  const them: Player = me === 1 ? 2 : 1;
  const open = Array.from({ length: COLS }, (_, c) => c).filter(
    (c) => drop(grid, c, me) !== null,
  );
  for (const c of open) if (winner(drop(grid, c, me)!) === me) return c;
  for (const c of open) if (winner(drop(grid, c, them)!) === them) return c;
  const safe = open.filter((c) => {
    const after = drop(grid, c, me)!;
    const reply = drop(after, c, them);
    return !reply || winner(reply) !== them;
  });
  const choices = safe.length > 0 ? safe : open;
  const weighted = [...choices].sort(
    (a, b) => Math.abs(a - 3) + rng() * 2 - (Math.abs(b - 3) + rng() * 2),
  );
  return weighted[0];
}
