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

/** Play time bought: runs until `endsAt` (an instant). */
export interface GameSession {
  id: string;
  memberId: string;
  memberName: string;
  minutes: number;
  points: number;
  game: string | null;
  startedAt: string;
  endsAt: string;
}

/** Buying play time; the PIN only when the family asks for one. */
export interface StartGameSessionRequest {
  memberId: string;
  minutes: number;
  game?: string;
  approverMemberId?: string;
  pin?: string;
}
