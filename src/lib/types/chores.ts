import type { FamilyColor } from "./family";

/**
 * AFTER_DONE comes back `repeatEveryDays` after it was last done (a shower every 2 days);
 * EVERY_N_DAYS is due every `repeatEveryDays` days from its start, done or not (trash
 * every other day); ONCE is a one-off job, due until it is done.
 */
export type ChoreCadence =
  | "DAILY"
  | "WEEKLY"
  | "MONTHLY"
  | "AFTER_DONE"
  | "EVERY_N_DAYS"
  | "ONCE";

/** Cadences that take a number of days (`repeatEveryDays`). */
export function cadenceTakesAGap(cadence: ChoreCadence): boolean {
  return cadence === "AFTER_DONE" || cadence === "EVERY_N_DAYS";
}

/** java.time.DayOfWeek names, as the API sends them (ISO order, Monday first). */
export type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export const DAYS_OF_WEEK: readonly DayOfWeek[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];
export type ChoreScope = "TODAY" | "THIS_WEEK" | "THIS_MONTH";

export interface ChoreBoardItem {
  templateId: string;
  title: string;
  cadence: ChoreCadence;
  /** Weekly chores only: the days it is due; empty means once a week on any day. */
  daysOfWeek?: DayOfWeek[];
  /** Null when the chore is for anyone. */
  assignedToMemberId: string | null;
  completed: boolean;
  completedAt: string | null;
  /** Who got the credit; the assignee unless someone else picked it up. */
  completedByMemberId?: string | null;
  /** PENDING while a kid's chore waits for a parent; null when not done. */
  status?: ChoreCompletionStatus | null;
  /** The chore's points; null for chores made before points existed. */
  points?: number | null;
  /** AFTER_DONE: days from one completion until due again; EVERY_N_DAYS: days apart. */
  repeatEveryDays?: number | null;
  /** "HH:mm" when in the day it is meant to be done; null for any time. */
  timeOfDay?: string | null;
  /** One emoji, or null. */
  icon?: string | null;
}

export type ChoreCompletionStatus = "PENDING" | "APPROVED";

export interface ChoreAssigneeGroup {
  /** Null for the "anyone" group of unassigned chores, listed first. */
  member: null | {
    id: string;
    name: string;
    color: FamilyColor;
  };
  summary: {
    total: number;
    completed: number;
    remaining: number;
  };
  chores: ChoreBoardItem[];
}

export interface ChoreScopeBoard {
  scope: ChoreScope;
  periodStartDate: string;
  periodEndDate: string;
  summary: {
    total: number;
    completed: number;
    remaining: number;
  };
  assignees: ChoreAssigneeGroup[];
}

export interface ChoresBoard {
  timezone: string;
  today: ChoreScopeBoard;
  thisWeek: ChoreScopeBoard;
  thisMonth: ChoreScopeBoard;
}

export interface CreateChoreTemplateRequest {
  title: string;
  /** One chore is created per member; empty means a chore for anyone. */
  assignedToMemberIds: string[];
  cadence: ChoreCadence;
  /** Weekly chores only; omitted or empty means once a week on any day. */
  daysOfWeek?: DayOfWeek[];
  activeFrom: string;
  /** 1 to 100; the form always asks for it. */
  points?: number;
  /** AFTER_DONE and EVERY_N_DAYS only, and required for them: 1 to 60. */
  repeatEveryDays?: number;
  /** "HH:mm"; omitted for any time. */
  timeOfDay?: string;
  /** One emoji; omitted for none. */
  icon?: string;
}

export interface UpdateChoreTemplateRequest {
  title?: string;
  assignedToMemberId?: string;
  cadence?: ChoreCadence;
  /** Omit to leave unchanged; [] clears the pinned days. */
  daysOfWeek?: DayOfWeek[];
  activeFrom?: string;
  archived?: boolean;
  points?: number;
  repeatEveryDays?: number;
  /** "HH:mm"; omit to leave unchanged. */
  timeOfDay?: string;
  /** True makes it an any-time chore again. */
  clearTimeOfDay?: boolean;
  /** Omit to leave unchanged; "" removes the icon. */
  icon?: string;
}

export interface ChoreTemplate {
  id: string;
  title: string;
  assignedToMemberId: string | null;
  cadence: ChoreCadence;
  daysOfWeek: DayOfWeek[];
  activeFrom: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  points?: number | null;
  repeatEveryDays?: number | null;
  timeOfDay?: string | null;
  icon?: string | null;
}

export interface UpdateCurrentPeriodCompletionRequest {
  scope: ChoreScope;
  periodStartDate: string;
  /** Required by the API for a chore anyone can do; defaults to the assignee. */
  completedByMemberId?: string;
  /** Unticking a kid's approved chore: the parent taking the points back, and their PIN. */
  approverMemberId?: string;
  pin?: string;
}

export interface ChoreCurrentPeriodState {
  scope: ChoreScope;
  periodStartDate: string;
  periodEndDate: string;
  item: ChoreBoardItem;
}

/** A kid's ticked chore waiting for a parent. */
export interface PendingChoreApproval {
  completionId: string;
  choreTemplateId: string;
  choreTitle: string;
  memberId: string | null;
  memberName: string;
  completedAt: string;
  periodStartDate: string;
  periodEndDate: string;
  /** Null for chores made before points; approving grants none. */
  points: number | null;
}

/** A parent's decision on waiting chores, checked against their own PIN. */
export interface ChoreApprovalRequest {
  approverMemberId: string;
  pin: string;
  approve?: string[];
  reject?: string[];
  reason?: string;
}

/** How many chores the decision changed (stale ones are skipped). */
export interface ChoreApprovalResult {
  approved: number;
  rejected: number;
}

/** A member's points balance. */
export interface ChorePoints {
  memberId: string;
  memberName: string;
  role: "PARENT" | "KID";
  points: number;
}

export type ChoreActivityKind =
  | "COMPLETED"
  | "APPROVED"
  | "REJECTED"
  | "UNCOMPLETED"
  | "REVERSED"
  | "REDEEMED"
  | "DECLINED"
  /** A parent gave (positive) or took away (negative) points by hand. */
  | "ADJUSTED"
  /** Play time bought in the games; carries the points spent. */
  | "GAMES"
  /** A kid submitted an ad-hoc request for points; no points change yet. */
  | "POINTS_REQUESTED"
  /** A parent approved a kid's point request; carries the points awarded. */
  | "POINTS_APPROVED"
  /** A parent declined a kid's point request; no points change. */
  | "POINTS_DECLINED"
  /** Learn time bought when a parent made Learn cost points; carries the points spent. */
  | "LEARN"
  | "FLASHCARDS";

/** One line of the chore log. */
export interface ChoreActivityEntry {
  id: string;
  kind: ChoreActivityKind;
  choreTemplateId: string | null;
  choreTitle: string;
  memberId: string | null;
  memberName: string;
  points: number;
  actorMemberId: string | null;
  actorName: string | null;
  reason: string | null;
  periodStartDate: string | null;
  /** An instant (ISO 8601). */
  occurredAt: string;
}

/** Opens the chore log with a parent's PIN; memberId narrows it to one person. */
export interface ChoreActivityRequest {
  approverMemberId: string;
  pin: string;
  memberId?: string;
}

/** A parent giving (positive) or taking away (negative) points by hand, with their PIN. */
export interface PointsAdjustmentRequest {
  approverMemberId: string;
  pin: string;
  memberId: string;
  points: number;
  reason?: string;
}

/** A parent naming themselves with their own PIN (opens the approvals list). */
export interface ParentPinRequest {
  approverMemberId: string;
  pin: string;
}

/** How many kids' chores wait; no details, so it needs no PIN. */
export interface PendingApprovalCount {
  count: number;
  /** Asks for rewards waiting too; absent from servers before the rewards shop. */
  rewardRequests?: number;
  /** Kid-submitted ad-hoc point requests waiting for a parent. */
  pointRequests?: number;
  /** Movies a kid asked for; absent from servers before 2026-12-14. */
  movieAsks?: number;
}

/** One waiting ad-hoc point request submitted by a member. */
export interface PointRequest {
  id: string;
  memberId: string;
  memberName: string;
  points: number;
  reason: string;
  requestedAt: string;
}

/** A member asking for points for a task outside recurring chores. */
export interface PointRequestCreateRequest {
  memberId: string;
  points: number;
  reason: string;
}

/** A parent approving and/or declining waiting point requests with their PIN. */
export interface PointRequestDecisionRequest {
  approverMemberId: string;
  pin: string;
  approve?: string[];
  decline?: string[];
  reason?: string;
}

export interface PointRequestDecisionResult {
  approved: number;
  declined: number;
}
