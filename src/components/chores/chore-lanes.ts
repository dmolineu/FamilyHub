import {
  type ChoreAssigneeGroup,
  type ChoresBoard,
  type FamilyColor,
  isRewardOfferedTo,
  type Reward,
} from "@/lib/types";

/** Someone in the family, as the board's lanes need them. */
export interface LaneMember {
  id: string;
  name: string;
  color: FamilyColor;
}

/**
 * One column of the chores board: one person's chores for today, this week and
 * this month, or the Anyone column (member null) of unassigned chores.
 */
export interface ChoreLane {
  /** The member's id, or "anyone". */
  key: string;
  member: ChoreAssigneeGroup["member"];
  today?: ChoreAssigneeGroup;
  thisWeek?: ChoreAssigneeGroup;
  thisMonth?: ChoreAssigneeGroup;
  /** Today's chores still to do. */
  todayLeft: number;
  /** This week's and this month's chores still to do. */
  laterLeft: number;
}

export const ANYONE_LANE_KEY = "anyone";

function hasChores(group: ChoreAssigneeGroup | undefined): boolean {
  return (group?.summary.total ?? 0) > 0;
}

/**
 * The board turned round from time columns into one column per person (user,
 * 2026-12-21: a kid had to find their name in three columns). People come in
 * family order, then Anyone. Everyone with a chore gets a column; with a person
 * shown in the header, only they (even with nothing to do) and Anyone do.
 */
export function buildChoreLanes(
  board: ChoresBoard,
  members: readonly LaneMember[],
  personId: string | null,
): ChoreLane[] {
  const groupOf = (
    scope: keyof Pick<ChoresBoard, "today" | "thisWeek" | "thisMonth">,
    memberId: string | null,
  ) =>
    board[scope].assignees.find((g) =>
      memberId === null ? g.member === null : g.member?.id === memberId,
    );

  const laneFor = (
    key: string,
    member: ChoreAssigneeGroup["member"],
  ): ChoreLane => {
    const id = member?.id ?? null;
    const today = groupOf("today", id);
    const thisWeek = groupOf("thisWeek", id);
    const thisMonth = groupOf("thisMonth", id);
    return {
      key,
      member,
      ...(hasChores(today) ? { today } : {}),
      ...(hasChores(thisWeek) ? { thisWeek } : {}),
      ...(hasChores(thisMonth) ? { thisMonth } : {}),
      todayLeft: today?.summary.remaining ?? 0,
      laterLeft:
        (thisWeek?.summary.remaining ?? 0) +
        (thisMonth?.summary.remaining ?? 0),
    };
  };

  const isEmpty = (lane: ChoreLane) =>
    !lane.today && !lane.thisWeek && !lane.thisMonth;

  const people = members
    .filter((m) => personId === null || m.id === personId)
    .map((m) => laneFor(m.id, { id: m.id, name: m.name, color: m.color }))
    .filter((lane) => personId !== null || !isEmpty(lane));
  const anyone = laneFor(ANYONE_LANE_KEY, null);
  return isEmpty(anyone) ? people : [...people, anyone];
}

/**
 * The cheapest reward on offer to the member that their points don't reach yet,
 * and how many more they need: what they are saving for. Null when everything on
 * offer is already within reach (or nothing is on offer).
 */
export function nextRewardFor(
  rewards: readonly Reward[],
  memberId: string,
  available: number,
): { reward: Reward; short: number } | null {
  const next = rewards
    .filter((r) => isRewardOfferedTo(r, memberId) && r.points > available)
    .sort((a, b) => a.points - b.points)[0];
  return next ? { reward: next, short: next.points - available } : null;
}
