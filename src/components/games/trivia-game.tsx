import { Check, Lightbulb, Star, Volume2, X } from "lucide-react";
import { useContext, useEffect, useMemo, useState } from "react";
import { useFamilyMembers } from "@/api";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/game-sound";
import { cn } from "@/lib/utils";
import { useGameSoundStore } from "@/stores/game-sound-store";
import { useTriviaStore } from "@/stores/trivia-store";
import type { HubGameProps } from "./catalog";
import { GamePausedContext } from "./engine/use-game-loop";
import { HeroPortrait, PlayersBar } from "./hero-ui";
import { type KidHero, useKidHeroes } from "./kid-heroes";
import type { HeroSlot } from "./logic/tag-team-dash";
import {
  answer,
  canTakeAway,
  currentTurn,
  DEFAULT_LIKES,
  isOver,
  levelFor,
  newTriviaGame,
  nextTurn,
  type TriviaGame as TriviaGameState,
  type TriviaPlayer,
  type TriviaTurn,
  takeAway,
} from "./logic/trivia";
import {
  TRIVIA_LEVELS,
  TRIVIA_TOPICS,
  type TriviaTopic,
} from "./logic/trivia-questions";

/** Questions for each player: about 4, 7 or 11 minutes for three. */
const LENGTHS = [3, 5, 8];
const topicOf = (id: TriviaTopic) =>
  TRIVIA_TOPICS.find((t) => t.id === id) ?? TRIVIA_TOPICS[0];
/** Where a player's choices are kept: under their member id, or their place in line. */
const choiceKey = (hero: KidHero) => hero.memberId ?? `place-${hero.slot}`;

/** What a voice should say: signs as words, and no emoji ("smiling cat face"). */
function spoken(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, "")
    .replace(/−/g, " minus ")
    .replace(/×/g, " times ")
    .replace(/÷/g, " divided by ")
    .replace(/°F/g, " degrees")
    .replace(/\s+/g, " ")
    .trim();
}

function voice(): SpeechSynthesis | undefined {
  return typeof SpeechSynthesisUtterance === "undefined"
    ? undefined
    : window.speechSynthesis;
}

function readAloud(turn: TriviaTurn, gone: readonly number[]) {
  const open = turn.answers.filter((_, i) => !gone.includes(i)).map(spoken);
  const words = new SpeechSynthesisUtterance(
    `${spoken(turn.question.text)} ${open.slice(0, -1).join(", ")}, or ${open.at(-1)}?`,
  );
  words.rate = 0.85; // slow enough for the youngest to follow
  voice()?.cancel();
  voice()?.speak(words);
}

/**
 * Trivia Trio: a quiz where up to three kids take turns by touch, each with questions
 * for their age and about what they like, and one question at the end for heads
 * together. No clock and no way to lose. The youngest level is read aloud.
 */
export function TriviaGame({
  playerMemberId,
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const { heroes, startSlot } = useKidHeroes(playerMemberId);
  const members = useFamilyMembers();
  const choices = useTriviaStore((s) => s.choices);
  const choose = useTriviaStore((s) => s.choose);
  const [picked, setPicked] = useState<HeroSlot[] | null>(null);
  const [each, setEach] = useState(LENGTHS[1]);
  const [choosingFor, setChoosingFor] = useState<HeroSlot | null>(null);
  const [game, setGame] = useState<TriviaGameState | null>(null);

  /** Until somebody taps: every kid of the family, else every member, else all three. */
  const everyone = useMemo(() => {
    const own = heroes.filter((h) => h.memberId !== null);
    const kids = own.filter(
      (h) => members.find((m) => m.id === h.memberId)?.role === "KID",
    );
    const start = kids.length > 0 ? kids : own.length > 0 ? own : heroes;
    return start.map((h) => h.slot);
  }, [heroes, members]);
  const playing = picked ?? everyone;

  const profile = (hero: KidHero): TriviaPlayer => {
    const chosen = choices[choiceKey(hero)];
    const birthday = members.find((m) => m.id === hero.memberId)?.birthday;
    return {
      slot: hero.slot,
      level: chosen?.level ?? levelFor(birthday, hero.slot, new Date()),
      likes: chosen?.likes ?? DEFAULT_LIKES[hero.slot],
    };
  };

  const start = () => {
    // Whoever's play time it is begins.
    const order = ([0, 1, 2] as const)
      .map((i) => ((startSlot + i) % 3) as HeroSlot)
      .filter((slot) => playing.includes(slot));
    setGame(
      newTriviaGame({
        players: order.map((slot) => profile(heroes[slot])),
        each,
        seen: useTriviaStore.getState().seen,
        rng,
      }),
    );
  };

  if (game && isOver(game)) {
    return (
      <Stars
        game={game}
        heroes={heroes}
        onAgain={start}
        onChange={() => setGame(null)}
      />
    );
  }
  if (game) {
    return <Asking game={game} heroes={heroes} rng={rng} onGame={setGame} />;
  }

  if (choosingFor !== null) {
    const hero = heroes[choosingFor];
    return (
      <TopicChooser
        hero={hero}
        likes={profile(hero).likes}
        onLikes={(likes) => choose(choiceKey(hero), { likes })}
        onDone={() => setChoosingFor(null)}
      />
    );
  }

  const toggle = (slot: HeroSlot) => {
    const next = playing.includes(slot)
      ? playing.filter((p) => p !== slot)
      : [...playing, slot];
    if (next.length > 0) setPicked(next);
  };

  return (
    <div className="flex h-full min-h-0 flex-col items-center overflow-y-auto p-3 sm:p-4">
      <div className="my-auto flex w-full max-w-6xl flex-col items-center gap-3 lg:gap-5">
        <p className="text-center text-xl font-semibold text-foreground lg:text-3xl">
          Take turns! Everybody gets questions of their own.
        </p>
        <div className="grid w-full gap-2 sm:grid-cols-3 sm:gap-3">
          {heroes.map((hero) => {
            const { level, likes } = profile(hero);
            const on = playing.includes(hero.slot);
            const names = likes.map((t) => topicOf(t).name).join(", ");
            return (
              <div
                key={hero.slot}
                className={cn(
                  "flex flex-row flex-wrap items-center justify-center gap-2 rounded-2xl border-4 bg-card p-2 sm:flex-col sm:p-4",
                  !on && "opacity-60",
                )}
                style={{ borderColor: on ? hero.colorHex : "transparent" }}
              >
                <button
                  type="button"
                  aria-label={`${hero.name} plays`}
                  aria-pressed={on}
                  onClick={() => toggle(hero.slot)}
                  className="flex min-h-14 items-center gap-2 rounded-xl px-2 sm:flex-col"
                >
                  <span className="size-12 lg:size-24">
                    <HeroPortrait hero={hero} size="fill" />
                  </span>
                  <span className="text-lg font-bold text-card-foreground lg:text-2xl">
                    {hero.name}
                  </span>
                </button>
                {/* biome-ignore lint/a11y/useSemanticElements: a row of toggles, not a form */}
                <div
                  role="group"
                  aria-label={`${hero.name}'s questions`}
                  className="flex gap-1"
                >
                  {TRIVIA_LEVELS.map((l) => (
                    <Button
                      key={l.id}
                      type="button"
                      size="sm"
                      variant={l.id === level ? "default" : "outline"}
                      aria-pressed={l.id === level}
                      onClick={() => choose(choiceKey(hero), { level: l.id })}
                      className="min-w-14 lg:text-lg"
                    >
                      {l.ages}
                    </Button>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`${hero.name}'s favorite topics: ${names || "a bit of everything"}`}
                  onClick={() => setChoosingFor(hero.slot)}
                  className="h-auto min-h-11 max-w-full flex-wrap whitespace-normal text-xl lg:text-3xl"
                >
                  {likes.length > 0
                    ? likes
                        .slice(0, 5)
                        .map((t) => topicOf(t).emoji)
                        .join(" ")
                    : "🎲"}
                  <span className="text-sm text-muted-foreground lg:text-base">
                    {likes.length > 5 ? `+${likes.length - 5} ` : ""}Change
                  </span>
                </Button>
              </div>
            );
          })}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: a row of toggles, not a form */}
        <div
          role="group"
          aria-label="How many questions"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          <span className="text-base text-muted-foreground lg:text-xl">
            Questions:
          </span>
          {LENGTHS.map((n) => (
            <Button
              key={n}
              type="button"
              variant={n === each ? "default" : "outline"}
              aria-pressed={n === each}
              onClick={() => setEach(n)}
              className="lg:h-14 lg:text-xl"
            >
              {n} each
            </Button>
          ))}
        </div>
        <Button
          className="min-h-14 w-48 text-lg lg:min-h-20 lg:w-72 lg:text-3xl"
          onClick={start}
        >
          Start
        </Button>
      </div>
    </div>
  );
}

/** One player's favorite topics: tap them on and off. */
function TopicChooser({
  hero,
  likes,
  onLikes,
  onDone,
}: {
  hero: KidHero;
  likes: readonly TriviaTopic[];
  onLikes: (likes: TriviaTopic[]) => void;
  onDone: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col items-center overflow-y-auto p-3 sm:p-4">
      <div className="my-auto flex w-full max-w-5xl flex-col items-center gap-3 lg:gap-6">
        <div className="flex items-center gap-3">
          <HeroPortrait hero={hero} />
          <p className="text-xl font-semibold text-foreground lg:text-3xl">
            What does {hero.name} like?
          </p>
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: a grid of toggles, not a form */}
        <div
          role="group"
          aria-label={`What does ${hero.name} like?`}
          className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3"
        >
          {TRIVIA_TOPICS.map((topic) => {
            const on = likes.includes(topic.id);
            return (
              <button
                key={topic.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onLikes(
                    on
                      ? likes.filter((t) => t !== topic.id)
                      : [...likes, topic.id],
                  )
                }
                className={cn(
                  "flex min-h-14 items-center gap-2 rounded-2xl border-4 bg-card px-3 py-2 text-left text-base font-semibold text-card-foreground lg:min-h-32 lg:flex-col lg:justify-center lg:text-center lg:text-xl",
                  on ? "border-primary" : "border-transparent opacity-70",
                )}
              >
                <span aria-hidden="true" className="text-2xl lg:text-5xl">
                  {topic.emoji}
                </span>
                {topic.name}
              </button>
            );
          })}
        </div>
        <p className="text-center text-base text-muted-foreground lg:text-xl">
          One question in three is still about something else.
        </p>
        <Button
          className="min-h-14 w-40 text-lg lg:w-60 lg:text-2xl"
          onClick={onDone}
        >
          Done
        </Button>
      </div>
    </div>
  );
}

/** The buttons under a question, sized by the card they are in. */
const CARD_BUTTON =
  "h-auto min-h-[clamp(2.75rem,10cqh,8rem)] px-[1em] text-[clamp(1rem,4.4cqmin,3rem)]";

const CHEERS = ["Yes!", "You got it!", "Brilliant!", "Super smart!", "Wow!"];

/** A question on the screen: whose turn, the answers, and what came of it. */
function Asking({
  game,
  heroes,
  rng,
  onGame,
}: {
  game: TriviaGameState;
  heroes: readonly KidHero[];
  rng: () => number;
  onGame: (game: TriviaGameState) => void;
}) {
  const turn = currentTurn(game);
  const { question, answers, slot } = turn;
  const hero = slot === null ? null : heroes[slot];
  const done = game.outcome === "right" || game.outcome === "shown";
  const paused = useContext(GamePausedContext);
  const muted = useGameSoundStore((s) => s.muted);
  const markSeen = useTriviaStore((s) => s.markSeen);
  const last = game.at === game.turns.length - 1;

  useEffect(() => markSeen(question.id), [markSeen, question.id]);

  // The youngest can't read yet, so their questions are read as they come up.
  useEffect(() => {
    const quiet = useGameSoundStore.getState().muted;
    if (turn.question.level === "little" && voice() && !quiet) {
      readAloud(turn, []);
    }
    return () => voice()?.cancel();
  }, [turn]);
  useEffect(() => {
    if (muted || paused) voice()?.cancel();
  }, [muted, paused]);

  const give = (index: number) => {
    const next = answer(game, index);
    if (next === game) return;
    voice()?.cancel();
    playSound(
      next.outcome === "right"
        ? game.outcome === "asking"
          ? "goal"
          : "bonus"
        : "bonk",
    );
    onGame(next);
  };

  // A keyboard plays too: number keys choose an answer, Enter goes on.
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (/^[1-4]$/.test(e.key)) give(Number(e.key) - 1);
      else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
        onGame(nextTurn(game));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const topic = topicOf(question.topic);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4 lg:gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-base font-semibold text-foreground lg:text-2xl">
        <PlayersBar
          heroes={heroes}
          slots={game.players}
          activeSlot={slot}
          extra={(s) => (
            <span className="flex items-center gap-1 tabular-nums">
              <Star
                aria-hidden="true"
                className="size-4 fill-amber-400 text-amber-500 lg:size-6"
              />
              {game.stars[s]}
            </span>
          )}
        />
        <span className="text-muted-foreground">
          Question {game.at + 1} of {game.turns.length}
        </span>
      </div>

      {/* A card of its own for every question, so each starts scrolled to the top. */}
      <div
        key={question.id}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-3xl border-4 bg-card p-2 [container-type:size] sm:p-4"
        style={{ borderColor: hero?.colorHex ?? "#f59e0b" }}
      >
        {/* Centred with an auto margin: when it doesn't fit, its top can still be reached. */}
        <div className="m-auto flex w-full flex-col items-center gap-[2.2cqh]">
          <div className="flex flex-wrap items-center justify-center gap-x-[2cqmin] gap-y-1">
            {(hero ? [hero] : game.players.map((s) => heroes[s])).map((h) => (
              <span key={h.slot} className="size-[clamp(2.25rem,13cqmin,9rem)]">
                <HeroPortrait hero={h} size="fill" />
              </span>
            ))}
            <span className="text-[clamp(1.25rem,6.5cqmin,4.5rem)] font-bold leading-tight text-card-foreground">
              {hero ? `${hero.name}'s turn` : "All together!"}
            </span>
            <span className="rounded-full bg-muted px-[0.8em] py-1 text-[clamp(1rem,3.6cqmin,2.5rem)] font-medium text-muted-foreground">
              {topic.emoji}
              <span className="hidden sm:inline"> {topic.name}</span>
            </span>
          </div>

          <h3 className="max-w-[92cqw] text-center text-[clamp(1.3rem,min(8cqh,5cqw),6rem)] font-bold leading-tight text-balance text-card-foreground">
            {question.text}
          </h3>

          {/* biome-ignore lint/a11y/useSemanticElements: buttons to choose from, not a form */}
          <div
            role="group"
            aria-label="Answers"
            className={cn(
              "grid w-full max-w-[94cqw] gap-[1.6cqh]",
              answers.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
            )}
          >
            {answers.map((text, i) => {
              const right = text === question.right;
              const out = game.gone.includes(i);
              return (
                <button
                  key={text}
                  type="button"
                  data-answer={text}
                  disabled={done || out}
                  onClick={() => give(i)}
                  className={cn(
                    "flex min-h-12 items-center gap-3 rounded-2xl border-4 px-4 py-1 text-left text-[clamp(1.1rem,min(5.6cqh,3cqw),4rem)] font-semibold leading-tight transition-transform active:scale-[0.98] sm:min-h-[max(3rem,15cqh)]",
                    done && right
                      ? "border-green-600 bg-green-100 text-green-950"
                      : out
                        ? "border-transparent bg-muted text-muted-foreground line-through opacity-60"
                        : done
                          ? "border-transparent bg-muted text-muted-foreground opacity-60"
                          : "border-primary/40 bg-background text-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="flex size-[1.7em] shrink-0 items-center justify-center rounded-full bg-primary text-[0.8em] text-primary-foreground"
                  >
                    {done && right ? (
                      <Check className="size-[1.1em]" />
                    ) : out ? (
                      <X className="size-[1.1em]" />
                    ) : (
                      i + 1
                    )}
                  </span>
                  {text}
                </button>
              );
            })}
          </div>

          <div className="flex min-h-[max(2rem,12cqh)] w-full flex-col items-center justify-center gap-1 text-center">
            <p
              role="status"
              className="text-[clamp(1.1rem,5cqmin,3.5rem)] font-semibold leading-tight text-card-foreground"
            >
              {game.outcome === "right" &&
                `${CHEERS[game.at % CHEERS.length]} ${game.won === 2 ? "2 stars" : "1 star"}${hero ? "" : " for everybody"}!`}
              {game.outcome === "again" && "Not that one. One more try!"}
              {game.outcome === "shown" &&
                `Good try! It was: ${question.right}`}
            </p>
            {done && question.fact && (
              <p className="max-w-[88cqw] text-[clamp(1rem,3.6cqmin,2.5rem)] leading-tight text-muted-foreground">
                {question.fact}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
            {done ? (
              <Button
                className={cn(CARD_BUTTON, "min-w-[40cqmin]")}
                onClick={() => onGame(nextTurn(game))}
              >
                {last ? "See the stars" : "Next"}
              </Button>
            ) : (
              <>
                {voice() && (
                  <Button
                    variant="outline"
                    className={CARD_BUTTON}
                    disabled={muted}
                    onClick={() => readAloud(turn, game.gone)}
                  >
                    <Volume2 className="size-[1.3em]" />
                    Read it to me
                  </Button>
                )}
                {slot !== null && (
                  <Button
                    variant="outline"
                    className={CARD_BUTTON}
                    disabled={!canTakeAway(game)}
                    onClick={() => onGame(takeAway(game, rng))}
                  >
                    <Lightbulb className="size-[1.3em]" />
                    Fewer answers
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The end: everybody's stars, and all of them together. */
function Stars({
  game,
  heroes,
  onAgain,
  onChange,
}: {
  game: TriviaGameState;
  heroes: readonly KidHero[];
  onAgain: () => void;
  onChange: () => void;
}) {
  const slots = [...game.players].sort((a, b) => a - b);
  const together = slots.reduce<number>((sum, s) => sum + game.stars[s], 0);
  return (
    <div className="flex h-full min-h-0 flex-col items-center overflow-y-auto p-3 sm:p-4">
      <div className="my-auto flex flex-col items-center gap-4 text-center lg:gap-8">
        <p
          role="status"
          className="text-3xl font-bold text-foreground lg:text-6xl"
        >
          {slots.length > 1
            ? `What a team! ${together} stars together`
            : `${together} stars!`}
        </p>
        <ul className="flex flex-wrap justify-center gap-3 lg:gap-6">
          {slots.map((s) => (
            <li
              key={s}
              className="flex w-full flex-wrap items-center justify-center gap-x-3 rounded-3xl border-4 bg-card p-2 sm:w-auto sm:min-w-40 sm:flex-col sm:gap-2 sm:p-4 lg:min-w-72 lg:p-8"
              style={{ borderColor: heroes[s].colorHex }}
            >
              <span className="size-12 sm:size-24 lg:size-40">
                <HeroPortrait hero={heroes[s]} size="fill" />
              </span>
              <span className="sr-only">
                {heroes[s].name}, {game.stars[s]} stars
              </span>
              <span
                aria-hidden="true"
                className="text-xl font-bold text-card-foreground lg:text-3xl"
              >
                {heroes[s].name}
              </span>
              <span
                aria-hidden="true"
                className="flex items-center gap-2 text-3xl font-bold tabular-nums text-card-foreground lg:text-5xl"
              >
                <Star className="size-8 fill-amber-400 text-amber-500 lg:size-12" />
                {game.stars[s]}
              </span>
              {game.firstTries[s] > 0 && (
                <span className="text-base text-muted-foreground lg:text-xl">
                  {game.firstTries[s]} right at the first try
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap justify-center gap-3">
          <Button
            className="min-h-14 text-lg lg:min-h-20 lg:px-10 lg:text-3xl"
            onClick={onAgain}
          >
            Play again
          </Button>
          <Button
            variant="outline"
            className="min-h-14 text-lg lg:min-h-20 lg:px-10 lg:text-3xl"
            onClick={onChange}
          >
            Change players
          </Button>
        </div>
      </div>
    </div>
  );
}
