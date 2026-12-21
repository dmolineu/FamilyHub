import { describe, expect, it } from "vitest";
import type {
  ChoreAssigneeGroup,
  ChoreScopeBoard,
  ChoresBoard,
  Reward,
} from "@/lib/types";
import { buildChoreLanes, nextRewardFor } from "./chore-lanes";

const leo = { id: "leo", name: "Leo", color: "coral" as const };
const maya = { id: "maya", name: "Maya", color: "teal" as const };
const zev = { id: "zev", name: "Zev", color: "sky" as const };

function group(
  member: ChoreAssigneeGroup["member"],
  remaining: number,
  total: number,
): ChoreAssigneeGroup {
  return {
    member,
    summary: { total, completed: total - remaining, remaining },
    chores: [],
  };
}

function scope(
  key: ChoreScopeBoard["scope"],
  assignees: ChoreAssigneeGroup[],
): ChoreScopeBoard {
  return {
    scope: key,
    periodStartDate: "2026-05-17",
    periodEndDate: "2026-05-17",
    summary: { total: 0, completed: 0, remaining: 0 },
    assignees,
  };
}

const board: ChoresBoard = {
  timezone: "America/Los_Angeles",
  today: scope("TODAY", [group(null, 1, 1), group(maya, 2, 3)]),
  thisWeek: scope("THIS_WEEK", [group(leo, 1, 1)]),
  thisMonth: scope("THIS_MONTH", [group(maya, 0, 1)]),
};

describe("buildChoreLanes", () => {
  it("gives each person with chores one lane in family order, then Anyone last", () => {
    const lanes = buildChoreLanes(board, [leo, maya, zev], null);

    expect(lanes.map((lane) => lane.key)).toEqual(["leo", "maya", "anyone"]);
    const mayaLane = lanes[1];
    expect(mayaLane.today?.summary.remaining).toBe(2);
    expect(mayaLane.thisMonth?.summary.total).toBe(1);
    expect(mayaLane.thisWeek).toBeUndefined();
    expect(mayaLane.todayLeft).toBe(2);
    expect(lanes[0].todayLeft).toBe(0);
    expect(lanes[0].laterLeft).toBe(1);
  });

  it("shows only the person shown and Anyone, even when the person has no chores", () => {
    expect(
      buildChoreLanes(board, [leo, maya, zev], "maya").map((l) => l.key),
    ).toEqual(["maya", "anyone"]);

    const zevOnly = buildChoreLanes(board, [leo, maya, zev], "zev");
    expect(zevOnly.map((l) => l.key)).toEqual(["zev", "anyone"]);
    expect(zevOnly[0].member?.name).toBe("Zev");
    expect(zevOnly[0].todayLeft).toBe(0);
  });

  it("leaves Anyone out when no chore is unassigned", () => {
    const noAnyone = { ...board, today: scope("TODAY", [group(maya, 1, 1)]) };
    expect(
      buildChoreLanes(noAnyone, [leo, maya], null).map((l) => l.key),
    ).toEqual(["leo", "maya"]);
  });
});

describe("nextRewardFor", () => {
  const rewards: Reward[] = [
    { id: "r1", title: "Ice cream", description: null, points: 10 },
    { id: "r2", title: "Movie pick", description: null, points: 30 },
    {
      id: "r3",
      title: "Slime kit",
      description: null,
      points: 20,
      memberIds: ["maya"],
    },
  ];

  it("names the cheapest reward the person can't yet get, and how far off it is", () => {
    expect(nextRewardFor(rewards, "leo", 12)).toEqual({
      reward: rewards[1],
      short: 18,
    });
    expect(nextRewardFor(rewards, "maya", 12)).toEqual({
      reward: rewards[2],
      short: 8,
    });
  });

  it("is null when every reward on offer is already within reach", () => {
    expect(nextRewardFor(rewards, "leo", 40)).toBeNull();
  });
});
