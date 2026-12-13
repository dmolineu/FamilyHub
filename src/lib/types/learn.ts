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

/** Starting Learn time; a parent's own session carries their PIN (or unlock pass). */
export interface StartLearnSessionRequest {
  memberId: string;
  siteId: string;
  minutes: number;
  pin?: string;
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
