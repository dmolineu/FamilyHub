/**
 * Slide & Merge: number tiles on a 4 x 4 board slide all the same way; two equal tiles
 * that meet join into one of double the value. Pure functions over a number grid
 * (0 = empty).
 */
export type Board = number[][];
export type Direction = "left" | "right" | "up" | "down";

export const SIZE = 4;

/** Slides one row to the left, merging each pair once; returns the row and points gained. */
function slideRow(row: number[]): { row: number[]; gained: number } {
  const tiles = row.filter((v) => v > 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (i + 1 < tiles.length && tiles[i] === tiles[i + 1]) {
      out.push(tiles[i] * 2);
      gained += tiles[i] * 2;
      i++;
    } else {
      out.push(tiles[i]);
    }
  }
  while (out.length < row.length) out.push(0);
  return { row: out, gained };
}

function transpose(board: Board): Board {
  return board[0].map((_, c) => board.map((row) => row[c]));
}

/** The board after a move one way, the points its merges earned, and whether anything moved. */
export function move(
  board: Board,
  direction: Direction,
): { board: Board; gained: number; moved: boolean } {
  const horizontal = direction === "left" || direction === "right";
  const reverse = direction === "right" || direction === "down";
  let rows = horizontal ? board.map((r) => [...r]) : transpose(board);
  if (reverse) rows = rows.map((r) => [...r].reverse());
  let gained = 0;
  rows = rows.map((r) => {
    const slid = slideRow(r);
    gained += slid.gained;
    return slid.row;
  });
  if (reverse) rows = rows.map((r) => [...r].reverse());
  const next = horizontal ? rows : transpose(rows);
  const moved = next.some((r, i) => r.some((v, j) => v !== board[i][j]));
  return { board: next, gained, moved };
}

/** Drops a 2 (nine times in ten) or a 4 into a random empty square. */
export function spawn(board: Board, rng: () => number): Board {
  const empty: Array<[number, number]> = [];
  board.forEach((row, r) => {
    row.forEach((v, c) => {
      if (v === 0) empty.push([r, c]);
    });
  });
  if (empty.length === 0) return board;
  const [r, c] = empty[Math.floor(rng() * empty.length)];
  const next = board.map((row) => [...row]);
  next[r][c] = rng() < 0.9 ? 2 : 4;
  return next;
}

/** An empty board with two starting tiles. */
export function newSlideGame(rng: () => number): Board {
  const empty: Board = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  return spawn(spawn(empty, rng), rng);
}

/** False once the board is full and no two neighbours match: the game is over. */
export function canMove(board: Board): boolean {
  return (["left", "right", "up", "down"] as const).some(
    (d) => move(board, d).moved,
  );
}
