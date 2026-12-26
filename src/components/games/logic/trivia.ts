/**
 * Trivia Trio: up to three players take turns at one screen, each with questions at
 * their own level and mostly about what they like, then one question for everybody
 * together. Two stars for the first try, one for the second; a miss never costs any,
 * and after two misses the answer is shown. Once a game each player can have wrong
 * answers taken away. Pure state, so the screen only draws it. `rng` is Math.random in
 * play and a repeatable one in tests.
 */
import type { MemberBirthday } from "@/lib/types";
import type { HeroSlot } from "./tag-team-dash";
import {
  GENERAL_TOPICS,
  TRIVIA_LEVELS,
  TRIVIA_QUESTIONS,
  type TriviaLevel,
  type TriviaQuestion,
  type TriviaTopic,
} from "./trivia-questions";

export interface TriviaPlayer {
  slot: HeroSlot;
  level: TriviaLevel;
  likes: readonly TriviaTopic[];
}

export interface TriviaTurn {
  /** Whose question it is; null for the whole team's. */
  slot: HeroSlot | null;
  question: TriviaQuestion;
  /** The right and the wrong answers, mixed. */
  answers: string[];
}

/** `again`: one miss, one more try. `shown`: two misses, the answer is given. */
export type TriviaOutcome = "asking" | "again" | "right" | "shown";

type PerSlot = [number, number, number];

export interface TriviaGame {
  players: readonly HeroSlot[];
  turns: readonly TriviaTurn[];
  /** The turn being played; past the last one, the game is over. */
  at: number;
  outcome: TriviaOutcome;
  /** Answers that can't be chosen any more: missed, or taken away. */
  gone: readonly number[];
  /** Stars this question brought, once it is answered. */
  won: number;
  stars: PerSlot;
  /** Own questions answered right at the first try. */
  firstTries: PerSlot;
  /** Who has had wrong answers taken away already. */
  helped: readonly HeroSlot[];
}

/** Until somebody chooses, a player's place in line decides, like the heroes' powers. */
export const DEFAULT_LIKES: Record<HeroSlot, readonly TriviaTopic[]> = {
  0: ["football", "sports"],
  1: ["art", "myths", "gymnastics"],
  2: ["dinosaurs", "cars", "chess", "pokemon"],
};
const DEFAULT_LEVEL: Record<HeroSlot, TriviaLevel> = {
  0: "big",
  1: "middle",
  2: "little",
};

/** The level for a player's age, or for their place in line without a birth year. */
export function levelFor(
  birthday: MemberBirthday | null | undefined,
  slot: HeroSlot,
  today: Date,
): TriviaLevel {
  if (!birthday?.year) return DEFAULT_LEVEL[slot];
  const month = today.getMonth() + 1;
  const hadIt =
    month > birthday.month ||
    (month === birthday.month && today.getDate() >= birthday.day);
  const age = today.getFullYear() - birthday.year - (hadIt ? 0 : 1);
  return age >= 10 ? "big" : age >= 8 ? "middle" : "little";
}

function mixed<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Hands out questions: new ones first, in any order, then those asked longest ago.
 * Never the same one twice in a game.
 */
function dealer(seen: readonly string[], rng: () => number) {
  const lastAsked = new Map(seen.map((id, i) => [id, i]));
  const age = (q: TriviaQuestion) => lastAsked.get(q.id) ?? -1;
  const left = mixed(TRIVIA_QUESTIONS, rng).sort((a, b) => age(a) - age(b));
  return (level: TriviaLevel, topics: readonly TriviaTopic[]) => {
    let at = left.findIndex(
      (q) => q.level === level && topics.includes(q.topic),
    );
    if (at < 0) at = left.findIndex((q) => q.level === level);
    return left.splice(at, 1)[0];
  };
}

/** One of every so many of a player's questions is about something else. */
const OTHER_EVERY = 3;

/** Sets up a whole game: `each` questions a player, in the order given. */
export function newTriviaGame({
  players,
  each,
  seen,
  rng,
}: {
  players: readonly TriviaPlayer[];
  each: number;
  /** Ids of questions asked before on this screen, the oldest first. */
  seen: readonly string[];
  rng: () => number;
}): TriviaGame {
  const deal = dealer(seen, rng);
  const turn = (
    slot: HeroSlot | null,
    question: TriviaQuestion,
  ): TriviaTurn => ({
    slot,
    question,
    answers: mixed([question.right, ...question.wrong], rng),
  });
  const likes = players.map((p) => mixed(p.likes, rng));
  const others = players.map((p) => {
    const rest = GENERAL_TOPICS.filter((t) => !p.likes.includes(t));
    return mixed(rest.length > 0 ? rest : GENERAL_TOPICS, rng);
  });
  const turns: TriviaTurn[] = [];
  for (let round = 0; round < each; round++) {
    players.forEach((p, i) => {
      const other = round % OTHER_EVERY === OTHER_EVERY - 1;
      const from = other || likes[i].length === 0 ? others[i] : likes[i];
      const nth = other
        ? Math.floor(round / OTHER_EVERY)
        : round - Math.floor(round / OTHER_EVERY);
      turns.push(turn(p.slot, deal(p.level, [from[nth % from.length]])));
    });
  }
  if (players.length > 1) {
    // As hard as the oldest can manage: that is what heads together are for.
    const hardest = TRIVIA_LEVELS.map((l) => l.id)
      .filter((l) => players.some((p) => p.level === l))
      .at(-1);
    turns.push(turn(null, deal(hardest ?? "middle", GENERAL_TOPICS)));
  }
  return {
    players: players.map((p) => p.slot),
    turns,
    at: 0,
    outcome: "asking",
    gone: [],
    won: 0,
    stars: [0, 0, 0],
    firstTries: [0, 0, 0],
    helped: [],
  };
}

/** The turn on the screen; after the end, the last one. */
export function currentTurn(game: TriviaGame): TriviaTurn {
  return game.turns[Math.min(game.at, game.turns.length - 1)];
}

export function isOver(game: TriviaGame): boolean {
  return game.at >= game.turns.length;
}

function isAsking(game: TriviaGame): boolean {
  return (
    !isOver(game) && (game.outcome === "asking" || game.outcome === "again")
  );
}

/** Chooses an answer. A tap that can't count changes nothing (the same game comes back). */
export function answer(game: TriviaGame, index: number): TriviaGame {
  const { slot, question, answers } = currentTurn(game);
  if (!isAsking(game) || !answers[index] || game.gone.includes(index)) {
    return game;
  }
  if (answers[index] !== question.right) {
    return {
      ...game,
      gone: [...game.gone, index],
      outcome: game.outcome === "asking" ? "again" : "shown",
    };
  }
  const first = game.outcome === "asking";
  const won = first ? 2 : 1;
  const stars: PerSlot = [...game.stars];
  const firstTries: PerSlot = [...game.firstTries];
  for (const s of slot === null ? game.players : [slot]) {
    stars[s] += won;
  }
  if (slot !== null && first) firstTries[slot] += 1;
  return { ...game, outcome: "right", won, stars, firstTries };
}

/** Wrong answers can go once a game for each player, while more than two are left. */
export function canTakeAway(game: TriviaGame): boolean {
  const { slot, answers } = currentTurn(game);
  return (
    isAsking(game) &&
    slot !== null &&
    !game.helped.includes(slot) &&
    answers.length - game.gone.length > 2
  );
}

/** Takes wrong answers away until the right one and one other are left. */
export function takeAway(game: TriviaGame, rng: () => number): TriviaGame {
  const { slot, question, answers } = currentTurn(game);
  if (!canTakeAway(game) || slot === null) return game;
  const wrong = answers
    .map((_, i) => i)
    .filter((i) => answers[i] !== question.right && !game.gone.includes(i));
  return {
    ...game,
    gone: [...game.gone, ...mixed(wrong, rng).slice(1)],
    helped: [...game.helped, slot],
  };
}

/** On to the next question, once this one is done. */
export function nextTurn(game: TriviaGame): TriviaGame {
  if (isOver(game) || isAsking(game)) return game;
  return { ...game, at: game.at + 1, outcome: "asking", gone: [], won: 0 };
}
