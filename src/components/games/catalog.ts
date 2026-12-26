import { type ComponentType, lazy } from "react";
import { BubblePopGame } from "./bubble-pop-game";
import { FourInARowGame } from "./four-in-a-row-game";
import { MemoryMatchGame } from "./memory-match-game";
import { SlideMergeGame } from "./slide-merge-game";

// The action games are their own downloads, fetched the first time one is picked.
const FruitChopGame = lazy(() =>
  import("./fruit-chop-game").then((m) => ({ default: m.FruitChopGame })),
);
const BrickBreakerGame = lazy(() =>
  import("./brick-breaker-game").then((m) => ({ default: m.BrickBreakerGame })),
);
const AirHockeyGame = lazy(() =>
  import("./air-hockey-game").then((m) => ({ default: m.AirHockeyGame })),
);
const MoleBopGame = lazy(() =>
  import("./mole-bop-game").then((m) => ({ default: m.MoleBopGame })),
);
// The puzzle maker and its board are only fetched when someone picks Pupdoku.
const PupdukuGame = lazy(() =>
  import("./pupduku-game").then((m) => ({ default: m.PupdukuGame })),
);
const TagTeamDashGame = lazy(() =>
  import("./tag-team-dash-game").then((m) => ({ default: m.TagTeamDashGame })),
);
const TreasureDropGame = lazy(() =>
  import("./treasure-drop-game").then((m) => ({ default: m.TreasureDropGame })),
);
const CastleKeepGame = lazy(() =>
  import("./castle-keep-game").then((m) => ({ default: m.CastleKeepGame })),
);
const GardenGrowGame = lazy(() =>
  import("./garden-grow-game").then((m) => ({ default: m.GardenGrowGame })),
);
const PancakeRushGame = lazy(() =>
  import("./pancake-rush-game").then((m) => ({ default: m.PancakeRushGame })),
);
const RainbowBridgeGame = lazy(() =>
  import("./rainbow-bridge-game").then((m) => ({
    default: m.RainbowBridgeGame,
  })),
);
const TriviaGame = lazy(() =>
  import("./trivia-game").then((m) => ({ default: m.TriviaGame })),
);

/** What the player hands every game. */
export interface HubGameProps {
  /**
   * Called with a round's score when it ends, and with the score so far when the game
   * closes mid-round; games that keep no score never call it.
   */
  onScore?: (score: number) => void;
  /** The family member whose session is running, so hero games can start with them. */
  playerMemberId?: string;
}

/** A game built into FamilyHub: played by touch, on any screen, offline too. */
export interface HubGame {
  id: string;
  name: string;
  blurb: string;
  emoji: string;
  component: ComponentType<HubGameProps>;
  /** Keeps a score for the family leaderboard. */
  scored: boolean;
  /** Makes sound, so the player shows a mute button. */
  hasSound: boolean;
}

// The family's own hero games lead the list (asked 2026-12-13), with the co-op hero
// games right after them (asked 2026-12-14).
export const HUB_GAMES: readonly HubGame[] = [
  {
    id: "tag-team-dash",
    name: "Tag-Team Dash",
    blurb: "Jump, double-jump and tag siblings for power boosts",
    emoji: "⚡",
    component: TagTeamDashGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "treasure-drop",
    name: "Treasure Drop",
    blurb: "1 to 3 players catch treasures and dodge mud splats",
    emoji: "🎁",
    component: TreasureDropGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "castle-keep",
    name: "Castle Keep",
    blurb: "1 to 3 kids guard the castle wall together",
    emoji: "🏰",
    component: CastleKeepGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "rainbow-bridge",
    name: "Rainbow Bridge",
    blurb: "Hold your colour to keep the hero's bridge up",
    emoji: "🌈",
    component: RainbowBridgeGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "pancake-rush",
    name: "Pancake Rush",
    blurb: "Pour, flip, top and serve pancakes as a team",
    emoji: "🥞",
    component: PancakeRushGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "garden-grow",
    name: "Garden Grow",
    blurb: "Plant, water and weed a garden together",
    emoji: "🌻",
    component: GardenGrowGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "trivia-trio",
    name: "Trivia Trio",
    blurb: "Take turns: questions made for each of you",
    emoji: "🧠",
    component: TriviaGame,
    scored: false,
    hasSound: true,
  },
  {
    id: "memory-match",
    name: "Memory Match",
    blurb: "Find the pairs",
    emoji: "🐶",
    component: MemoryMatchGame,
    scored: false,
    hasSound: false,
  },
  {
    id: "slide-merge",
    name: "Slide & Merge",
    blurb: "Join numbers to grow them",
    emoji: "🔢",
    component: SlideMergeGame,
    scored: true,
    hasSound: false,
  },
  {
    id: "four-in-a-row",
    name: "Four in a Row",
    blurb: "Beat the hub or a friend",
    emoji: "🔴",
    component: FourInARowGame,
    scored: false,
    hasSound: false,
  },
  {
    id: "pupduku",
    name: "Pupdoku",
    blurb: "A puppy in every row, column and colour",
    emoji: "🐾",
    component: PupdukuGame,
    scored: true,
    hasSound: false,
  },
  {
    id: "bubble-pop",
    name: "Bubble Pop",
    blurb: "Pop them in 30 seconds",
    emoji: "🫧",
    component: BubblePopGame,
    scored: true,
    hasSound: false,
  },
  {
    id: "fruit-chop",
    name: "Fruit Chop",
    blurb: "Swipe to chop the fruit, not the bombs",
    emoji: "🍉",
    component: FruitChopGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "mole-bop",
    name: "Mole Bop",
    blurb: "Bop the moles in 30 seconds",
    emoji: "🔨",
    component: MoleBopGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "brick-breaker",
    name: "Brick Breaker",
    blurb: "Bounce the ball, clear the wall",
    emoji: "🧱",
    component: BrickBreakerGame,
    scored: true,
    hasSound: true,
  },
  {
    id: "air-hockey",
    name: "Air Hockey",
    blurb: "Two players, or play the hub",
    emoji: "🏒",
    component: AirHockeyGame,
    scored: false,
    hasSound: true,
  },
];
