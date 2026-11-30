/**
 * Memory Match: pairs of pictures dealt face down; turn two over, keep them if they
 * match. Pure state, so the screen only draws it. `rng` is Math.random in play and a
 * fixed function in tests.
 */
export interface MemoryCard {
  face: string;
  faceUp: boolean;
  matched: boolean;
}

export interface MemoryGame {
  cards: MemoryCard[];
  /** Face-up cards not yet matched: one after a first tap, two after a miss. */
  open: number[];
  /** Pairs of taps made. */
  turns: number;
}

/** Deals each face twice, shuffled, all face down. */
export function newMemoryGame(
  faces: readonly string[],
  rng: () => number,
): MemoryGame {
  const cards = faces.flatMap((face) => [face, face]);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return {
    cards: cards.map((face) => ({ face, faceUp: false, matched: false })),
    open: [],
    turns: 0,
  };
}

/**
 * Turns a card over. A tap after a miss first turns the missed pair back down. Taps on
 * a card already showing change nothing (the same game comes back).
 */
export function flip(game: MemoryGame, index: number): MemoryGame {
  const card = game.cards[index];
  if (!card || card.faceUp || card.matched) return game;
  let cards = game.cards.map((c) => ({ ...c }));
  let open = [...game.open];
  if (open.length === 2) {
    for (const i of open) cards[i].faceUp = false;
    open = [];
  }
  cards[index].faceUp = true;
  if (open.length === 0) {
    return { ...game, cards, open: [index] };
  }
  const first = open[0];
  const turns = game.turns + 1;
  if (cards[first].face === cards[index].face) {
    cards = cards.map((c, i) =>
      i === first || i === index ? { ...c, matched: true } : c,
    );
    return { cards, open: [], turns };
  }
  return { cards, open: [first, index], turns };
}

/** True once every pair is found. */
export function isWon(game: MemoryGame): boolean {
  return game.cards.every((card) => card.matched);
}
