import { describe, expect, it } from "vitest";
import type { HeroSlot } from "./tag-team-dash";
import {
  answer,
  canTakeAway,
  currentTurn,
  DEFAULT_LIKES,
  isOver,
  levelFor,
  newTriviaGame,
  nextTurn,
  type TriviaGame,
  type TriviaPlayer,
  takeAway,
} from "./trivia";
import {
  GENERAL_TOPICS,
  TRIVIA_LEVELS,
  TRIVIA_QUESTIONS,
  TRIVIA_TOPICS,
} from "./trivia-questions";

/** A small repeatable random number maker. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

const PLAYERS: TriviaPlayer[] = [
  { slot: 0, level: "big", likes: ["football", "sports"] },
  { slot: 1, level: "middle", likes: ["art", "myths", "gymnastics"] },
  { slot: 2, level: "little", likes: ["dinosaurs", "chess"] },
];

const start = (over: Partial<Parameters<typeof newTriviaGame>[0]> = {}) =>
  newTriviaGame({ players: PLAYERS, each: 6, seen: [], rng: dice(7), ...over });

const rightAt = (game: TriviaGame) => {
  const turn = currentTurn(game);
  return turn.answers.indexOf(turn.question.right);
};
const wrongAt = (game: TriviaGame) => {
  const turn = currentTurn(game);
  return turn.answers.findIndex(
    (a, i) => a !== turn.question.right && !game.gone.includes(i),
  );
};

describe("the questions", () => {
  it("has plenty for every topic at every level", () => {
    for (const topic of TRIVIA_TOPICS) {
      for (const level of TRIVIA_LEVELS) {
        const n = TRIVIA_QUESTIONS.filter(
          (q) => q.topic === topic.id && q.level === level.id,
        ).length;
        expect(n, `${topic.id}, ${level.id}`).toBeGreaterThanOrEqual(7);
      }
    }
    expect(TRIVIA_QUESTIONS.length).toBeGreaterThan(400);
  });

  it("has more for what each place in line likes at its usual level", () => {
    const usual = { 0: "big", 1: "middle", 2: "little" } as const;
    for (const slot of [0, 1, 2] as const) {
      const n = TRIVIA_QUESTIONS.filter(
        (q) => q.level === usual[slot] && DEFAULT_LIKES[slot].includes(q.topic),
      ).length;
      expect(n, `place ${slot}`).toBeGreaterThanOrEqual(40);
    }
  });

  it("are written right: short, one right answer, no two answers alike", () => {
    const asked = new Set<string>();
    for (const q of TRIVIA_QUESTIONS) {
      expect(q.text, q.text).toMatch(/\?$/);
      expect(q.text.length, q.text).toBeLessThanOrEqual(110);
      expect(asked.has(q.text.toLowerCase()), `twice: ${q.text}`).toBe(false);
      asked.add(q.text.toLowerCase());
      expect(q.wrong, q.text).toHaveLength(q.level === "little" ? 2 : 3);
      const all = [q.right, ...q.wrong].map((a) => a.toLowerCase());
      expect(new Set(all).size, `answers alike: ${q.text}`).toBe(all.length);
      for (const a of all) {
        expect(a.length, `${q.text} ${a}`).toBeGreaterThan(0);
        expect(a.length, `${q.text} ${a}`).toBeLessThanOrEqual(44);
      }
      if (q.fact) expect(q.fact, q.text).toMatch(/^.{8,130}[.!]$/u);
    }
    expect(new Set(TRIVIA_QUESTIONS.map((q) => q.id)).size).toBe(
      TRIVIA_QUESTIONS.length,
    );
  });

  it("never gives the answer away by an emoji on just one of the answers", () => {
    const emoji = /\p{Extended_Pictographic}/u;
    for (const q of TRIVIA_QUESTIONS) {
      const marked = [q.right, ...q.wrong].map((a) => emoji.test(a));
      expect(new Set(marked).size, q.text).toBe(1);
    }
  });
});

describe("a player's level", () => {
  const today = new Date(2026, 5, 15);
  it("follows their age when the birth year is known", () => {
    expect(levelFor({ month: 6, day: 15, year: 2016 }, 2, today)).toBe("big");
    expect(levelFor({ month: 6, day: 16, year: 2016 }, 2, today)).toBe(
      "middle",
    );
    expect(levelFor({ month: 1, day: 1, year: 2018 }, 0, today)).toBe("middle");
    expect(levelFor({ month: 7, day: 1, year: 2018 }, 0, today)).toBe("little");
  });

  it("goes by their place in line when it isn't", () => {
    expect(levelFor({ month: 6, day: 15 }, 0, today)).toBe("big");
    expect(levelFor(null, 1, today)).toBe("middle");
    expect(levelFor(undefined, 2, today)).toBe("little");
  });
});

describe("a trivia game", () => {
  it("goes round the players, then ends with a question for the whole team", () => {
    const game = start();
    expect(game.turns.map((t) => t.slot)).toEqual([
      ...Array.from({ length: 6 }, () => [0, 1, 2]).flat(),
      null,
    ]);
    const ids = game.turns.map((t) => t.question.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("asks each player at their own level, mostly about what they like", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = start({ rng: dice(seed) });
      for (const p of PLAYERS) {
        const own = game.turns.filter((t) => t.slot === p.slot);
        expect(own.every((t) => t.question.level === p.level)).toBe(true);
        const liked = own.filter((t) => p.likes.includes(t.question.topic));
        expect(liked).toHaveLength(4);
        const other = own.filter((t) => !p.likes.includes(t.question.topic));
        expect(
          other.every((t) => GENERAL_TOPICS.includes(t.question.topic)),
        ).toBe(true);
      }
      expect(game.turns.at(-1)?.question.level).toBe("big");
    }
  });

  it("still finds questions for a player who likes nothing or everything", () => {
    for (const likes of [[], TRIVIA_TOPICS.map((t) => t.id)]) {
      const game = start({
        players: [{ slot: 1, level: "middle", likes }],
        each: 8,
      });
      expect(game.turns).toHaveLength(8);
    }
  });

  it("has no team question for somebody playing alone", () => {
    const game = start({ players: [PLAYERS[1]] });
    expect(game.turns.every((t) => t.slot === 1)).toBe(true);
  });

  it("doesn't repeat a question from earlier games while there are new ones", () => {
    let seen: string[] = [];
    const player: TriviaPlayer[] = [
      { slot: 2, level: "little", likes: ["chess"] },
    ];
    const chess = TRIVIA_QUESTIONS.filter(
      (q) => q.topic === "chess" && q.level === "little",
    ).length;
    const askedChess: string[] = [];
    for (let i = 0; askedChess.length + 2 <= chess; i++) {
      const game = start({ players: player, each: 3, seen, rng: dice(i + 1) });
      const ids = game.turns.map((t) => t.question.id);
      askedChess.push(...ids.filter((id) => id.startsWith("chess")));
      seen = [...seen, ...ids];
    }
    expect(new Set(askedChess).size).toBe(askedChess.length);
    // All used up: the ones asked longest ago come back first.
    const all = TRIVIA_QUESTIONS.filter(
      (q) => q.topic === "chess" && q.level === "little",
    ).map((q) => q.id);
    const again = start({ players: player, each: 1, seen: all });
    expect(again.turns[0].question.id).toBe(all[0]);
  });

  it("mixes up where the right answer is", () => {
    const places = new Set<number>();
    for (let seed = 1; seed < 9; seed++) {
      const game = start({ rng: dice(seed) });
      for (const t of game.turns) {
        places.add(t.answers.indexOf(t.question.right));
        expect([...t.answers].sort()).toEqual(
          [t.question.right, ...t.question.wrong].sort(),
        );
      }
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3]);
  });

  it("gives two stars at the first try, one at the second", () => {
    const game = start();
    const first = answer(game, rightAt(game));
    expect(first).toMatchObject({
      outcome: "right",
      won: 2,
      stars: [2, 0, 0],
    });
    expect(nextTurn(first).won).toBe(0);
    expect(first.firstTries).toEqual([1, 0, 0]);

    const miss = answer(game, wrongAt(game));
    expect(miss.outcome).toBe("again");
    expect(miss.stars).toEqual([0, 0, 0]);
    const second = answer(miss, rightAt(miss));
    expect(second).toMatchObject({
      outcome: "right",
      won: 1,
      stars: [1, 0, 0],
    });
    expect(second.firstTries).toEqual([0, 0, 0]);
  });

  it("shows the answer after two misses, and takes no stars away", () => {
    const game = { ...start(), stars: [3, 0, 0] as [number, number, number] };
    const miss = answer(game, wrongAt(game));
    const shown = answer(miss, wrongAt(miss));
    expect(shown).toMatchObject({ outcome: "shown", stars: [3, 0, 0] });
  });

  it("takes no more answers once a question is done, nor a crossed-out one", () => {
    const game = start();
    const wrong = wrongAt(game);
    const miss = answer(game, wrong);
    expect(answer(miss, wrong)).toBe(miss);
    const done = answer(game, rightAt(game));
    expect(answer(done, wrong)).toBe(done);
    expect(answer(game, 99)).toBe(game);
  });

  it("takes wrong answers away down to two, once a game for each player", () => {
    const game = start();
    expect(canTakeAway(game)).toBe(true);
    const helped = takeAway(game, dice(3));
    expect(helped.gone).toHaveLength(currentTurn(game).answers.length - 2);
    expect(helped.gone).not.toContain(rightAt(game));
    expect(canTakeAway(helped)).toBe(false);
    expect(takeAway(helped, dice(3))).toBe(helped);
    // Still two stars: asking for help is smart.
    let on = answer(helped, rightAt(helped));
    expect(on.stars).toEqual([2, 0, 0]);
    on = nextTurn(on);
    expect(currentTurn(on).slot).toBe(1);
    expect(canTakeAway(on)).toBe(true);
    // Back to the first player: used up for this game.
    for (let i = 0; i < 2; i++) on = nextTurn(answer(on, rightAt(on)));
    expect(currentTurn(on).slot).toBe(0);
    expect(canTakeAway(on)).toBe(false);
  });

  it("can't take anything away when only two answers are left", () => {
    let game = start({ players: [PLAYERS[2]] });
    game = answer(game, wrongAt(game));
    expect(canTakeAway(game)).toBe(false);
  });

  it("moves on only when a question is done, and gives everyone the team's stars", () => {
    let game = start({ each: 1 });
    expect(nextTurn(game)).toBe(game);
    for (let i = 0; i < 3; i++) game = nextTurn(answer(game, rightAt(game)));
    expect(game.stars).toEqual([2, 2, 2]);
    expect(currentTurn(game).slot).toBeNull();
    expect(canTakeAway(game)).toBe(false);
    game = answer(game, rightAt(game));
    expect(game.stars).toEqual([4, 4, 4]);
    expect(isOver(game)).toBe(false);
    game = nextTurn(game);
    expect(isOver(game)).toBe(true);
    expect(nextTurn(game)).toBe(game);
  });

  it("gives the team's stars only to those who are playing", () => {
    const two = PLAYERS.filter((p) => p.slot !== (1 as HeroSlot));
    let game = start({ each: 1, players: two });
    while (!isOver(game)) game = nextTurn(answer(game, rightAt(game)));
    expect(game.stars).toEqual([4, 0, 4]);
  });
});
