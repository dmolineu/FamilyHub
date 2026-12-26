/**
 * Trivia Trio's questions: every topic at three levels. The questions themselves are in
 * `trivia-bank-little.ts`, `-middle.ts` and `-big.ts`, one line each, so adding one is
 * adding a line:
 *
 *     Question? | right answer | wrong | wrong | wrong | A fact to tell afterwards.
 *
 * The youngest level has two wrong answers instead of three; the fact is optional. Add
 * new ones at the END of their topic: which ones were asked is remembered by place.
 * Only things that stay true: no current champions or records that may fall.
 */
import { BIG } from "./trivia-bank-big";
import { LITTLE } from "./trivia-bank-little";
import { MIDDLE } from "./trivia-bank-middle";

export type TriviaLevel = "little" | "middle" | "big";

export type TriviaTopic =
  | "football"
  | "sports"
  | "art"
  | "myths"
  | "gymnastics"
  | "dinosaurs"
  | "cars"
  | "chess"
  | "pokemon"
  | "animals"
  | "space"
  | "science"
  | "world"
  | "numbers"
  | "words";

export interface TriviaQuestion {
  id: string;
  topic: TriviaTopic;
  level: TriviaLevel;
  text: string;
  right: string;
  wrong: string[];
  fact?: string;
}

/** Easiest first; `ages` is what the level buttons say. */
export const TRIVIA_LEVELS: readonly { id: TriviaLevel; ages: string }[] = [
  { id: "little", ages: "5–7" },
  { id: "middle", ages: "8–9" },
  { id: "big", ages: "10+" },
];

export const TRIVIA_TOPICS: readonly {
  id: TriviaTopic;
  name: string;
  emoji: string;
}[] = [
  { id: "football", name: "Football", emoji: "🏈" },
  { id: "sports", name: "Sports", emoji: "🏅" },
  { id: "art", name: "Art & colors", emoji: "🎨" },
  { id: "myths", name: "Unicorns & tales", emoji: "🦄" },
  { id: "gymnastics", name: "Gymnastics", emoji: "🤸" },
  { id: "dinosaurs", name: "Dinosaurs", emoji: "🦖" },
  { id: "cars", name: "Jeeps & trucks", emoji: "🚙" },
  { id: "chess", name: "Chess", emoji: "♟️" },
  { id: "pokemon", name: "Pokémon", emoji: "⚡" },
  { id: "animals", name: "Animals", emoji: "🐾" },
  { id: "space", name: "Space", emoji: "🚀" },
  { id: "science", name: "Science & nature", emoji: "🔬" },
  { id: "world", name: "Our world", emoji: "🌍" },
  { id: "numbers", name: "Numbers", emoji: "🔢" },
  { id: "words", name: "Words & riddles", emoji: "💬" },
];

/** What anybody may be asked about, besides what they like. */
export const GENERAL_TOPICS: readonly TriviaTopic[] = [
  "animals",
  "space",
  "science",
  "world",
  "numbers",
  "words",
];

type Bank = Record<TriviaTopic, string>;

function read(level: TriviaLevel, bank: Bank): TriviaQuestion[] {
  const answers = level === "little" ? 3 : 4;
  return TRIVIA_TOPICS.flatMap(({ id: topic }) =>
    bank[topic]
      .trim()
      .split("\n")
      .map((line, i) => {
        const [text, right, ...rest] = line.split("|").map((s) => s.trim());
        return {
          id: `${topic}-${level}-${i}`,
          topic,
          level,
          text,
          right,
          wrong: rest.slice(0, answers - 1),
          fact: rest[answers - 1],
        };
      }),
  );
}

export const TRIVIA_QUESTIONS: readonly TriviaQuestion[] = [
  ...read("little", LITTLE),
  ...read("middle", MIDDLE),
  ...read("big", BIG),
];
