/**
 * Learn (plan PLAN-2026-12-13-learn-sites.md in the homelab repo): fun and educational
 * sites a parent picks for the kids.
 */

/** How a site opens. Phase 1 builds LINK only; the others are kept for later phases. */
export type LearnSiteKind = "LINK" | "FRAME" | "NATIVE";

/** One site on the family's Learn list. */
export interface LearnSite {
  id: string;
  title: string;
  /** An http or https address (the server refuses anything else). */
  url: string;
  category: string | null;
  /** One emoji for the tile. */
  icon: string | null;
  kind: LearnSiteKind;
  sortOrder: number;
  enabled: boolean;
  /** Who sees it; empty means everyone. */
  memberIds: string[];
}

/** Adding or changing a site; needs a parent's unlock. */
export interface LearnSiteInput {
  title: string;
  url: string;
  category?: string | null;
  icon?: string | null;
  enabled?: boolean;
  memberIds: string[];
}

/** A kid's own daily limit, in place of the family's. */
export interface LearnMemberLimit {
  memberId: string;
  dailyMinutes: number;
}

/**
 * How the family runs Learn: free unless `costsPoints`, then at Learn's own rate (apart
 * from games), and a daily limit for kids. Anyone may read it.
 */
export interface LearnSettings {
  enabled: boolean;
  costsPoints: boolean;
  pointsPerBlock: number;
  blockMinutes: number;
  dailyCapEnabled: boolean;
  dailyCapMinutes: number;
  memberLimits: LearnMemberLimit[];
}

/** A parent changing settings; fields left out keep their value. */
export type LearnSettingsUpdate = Partial<LearnSettings>;

/** Time on a Learn site, counted apart from game time; it ends at `endsAt`. */
export interface LearnSession {
  id: string;
  memberId: string;
  memberName: string;
  siteId: string | null;
  siteTitle: string;
  /** The site's address for the wall's helper; null once the site was removed. */
  siteUrl: string | null;
  minutes: number;
  points: number;
  startedAt: string;
  endsAt: string;
}

/** Starting Learn time; a parent's own session carries their PIN, or a parent override lifts a kid's daily limit. */
export interface StartLearnSessionRequest {
  memberId: string;
  siteId: string;
  minutes: number;
  pin?: string;
  approverMemberId?: string;
  parentOverride?: boolean;
}

/**
 * A member's Learn minutes today (a session stopped early counts the minutes it ran)
 * and their daily limit, or null when they have none (parents, or the limit is off).
 */
export interface LearnToday {
  memberId: string;
  memberName: string;
  usedMinutes: number;
  limitMinutes: number | null;
}

/**
 * A flashcard deck (Learn → Flashcards): shared (memberId null) or one member's own.
 * The counts are for the member asked about: cards due now, new cards still allowed
 * today, answers today, and whether today's points were already given.
 */
export interface FlashcardDeck {
  id: string;
  title: string;
  subject: string | null;
  memberId: string | null;
  pointsPerSession: number;
  starterKey: string | null;
  cardCount: number;
  dueCount: number;
  newCount: number;
  reviewedToday: number;
  awardedToday: boolean;
}

/** A starter deck a parent can add with one tap. */
export interface FlashcardStarter {
  key: string;
  title: string;
  subject: string;
  cardCount: number;
}

/** One card's two sides. */
export interface Flashcard {
  id: string;
  front: string;
  back: string;
}

/** The four answers, as the spaced-repetition scheduler takes them. */
export type FlashcardRating = "AGAIN" | "HARD" | "GOOD" | "EASY";

/** After an answer: when the card comes back, what's left today, points earned. */
export interface FlashcardReviewResult {
  dueAt: string;
  queueLeft: number;
  reviewedToday: number;
  pointsAwarded: number;
}

/** A new deck with its first cards. */
export interface FlashcardDeckInput {
  title: string;
  memberId: string | null;
  pointsPerSession: number;
  cards: { front: string; back: string }[];
}
