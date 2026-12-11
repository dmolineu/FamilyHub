/** How the family sells play time; anyone may read it. Limits apply to kids only. */
export interface GameSettings {
  enabled: boolean;
  pointsPerBlock: number;
  blockMinutes: number;
  allowedHoursEnabled: boolean;
  /** "HH:mm", or null until a parent sets it. */
  allowedFrom: string | null;
  allowedUntil: string | null;
  dailyCapEnabled: boolean;
  dailyCapMinutes: number | null;
  choresFirst: boolean;
  pinToStart: boolean;
  /** The most points a kid may spend on one session (parents unlimited); absent from older servers. */
  maxPointsPerSession?: number;
}

/** A parent changing settings with their PIN; fields left out keep their value. */
export type GameSettingsUpdate = Partial<GameSettings> & {
  approverMemberId: string;
  pin: string;
};

/**
 * Play time bought: runs until `endsAt` (an instant). A parent's session with no time
 * limit has no `endsAt` and runs until someone stops it.
 */
export interface GameSession {
  id: string;
  memberId: string;
  memberName: string;
  minutes: number;
  points: number;
  game: string | null;
  startedAt: string;
  endsAt?: string | null;
}

/**
 * Buying play time: minutes, or (parents only) `unlimited`; the PIN only when the family
 * asks for one.
 */
export interface StartGameSessionRequest {
  memberId: string;
  minutes?: number;
  unlimited?: boolean;
  game?: string;
  approverMemberId?: string;
  pin?: string;
  /**
   * A parent lets a kid play anyway past chores first, the daily cap or the hours;
   * needs that parent's PIN (user, 2026-12-10). Points are still paid.
   */
  parentOverride?: boolean;
}

/** One line of the family leaderboard: a member's best in one game. */
export interface GameBestScore {
  memberId: string;
  memberName: string;
  /** The catalog id, such as "fruit-chop". */
  game: string;
  score: number;
  achievedAt: string;
}

/** A round's score, sent with the session it was played in (the session says whose). */
export interface SubmitGameScoreRequest {
  sessionId: string;
  game: string;
  score: number;
}

/** What a sent score did: the player's best after it, a new best, a family record. */
export interface GameScoreResult {
  game: string;
  score: number;
  best: number;
  newBest: boolean;
  familyRecord: boolean;
}
