import type { ComponentType } from "react";
import { BubblePopGame } from "./bubble-pop-game";
import { FourInARowGame } from "./four-in-a-row-game";
import { MemoryMatchGame } from "./memory-match-game";
import { SlideMergeGame } from "./slide-merge-game";

/** A game built into FamilyHub: played by touch, on any screen, offline too. */
export interface HubGame {
  id: string;
  name: string;
  blurb: string;
  emoji: string;
  component: ComponentType;
}

export const HUB_GAMES: readonly HubGame[] = [
  {
    id: "memory-match",
    name: "Memory Match",
    blurb: "Find the pairs",
    emoji: "🐶",
    component: MemoryMatchGame,
  },
  {
    id: "slide-merge",
    name: "Slide & Merge",
    blurb: "Join numbers to grow them",
    emoji: "🔢",
    component: SlideMergeGame,
  },
  {
    id: "four-in-a-row",
    name: "Four in a Row",
    blurb: "Beat the hub or a friend",
    emoji: "🔴",
    component: FourInARowGame,
  },
  {
    id: "bubble-pop",
    name: "Bubble Pop",
    blurb: "Pop them in 30 seconds",
    emoji: "🫧",
    component: BubblePopGame,
  },
];
