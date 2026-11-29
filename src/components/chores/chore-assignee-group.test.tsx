import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type {
  ChoreBoardItem,
  ChoreAssigneeGroup as GroupData,
} from "@/lib/types";
import { renderWithUser, seedFamilyStore } from "@/test/test-utils";
import { ChoreAssigneeGroup } from "./chore-assignee-group";

function chore(id: string, title: string, timeOfDay?: string): ChoreBoardItem {
  return {
    templateId: id,
    title,
    cadence: "DAILY",
    assignedToMemberId: "member-1",
    completed: false,
    completedAt: null,
    timeOfDay: timeOfDay ?? null,
  };
}

function group(chores: ChoreBoardItem[]): GroupData {
  return {
    member: { id: "member-1", name: "Ella", color: "purple" },
    summary: { total: chores.length, completed: 0, remaining: chores.length },
    chores,
  };
}

describe("ChoreAssigneeGroup parts of the day", () => {
  beforeEach(() => {
    seedFamilyStore({
      members: [{ id: "member-1", name: "Ella", color: "purple" }],
    });
  });

  it("splits a person's timed chores into morning, afternoon, evening and any time", () => {
    renderWithUser(
      <ChoreAssigneeGroup
        group={group([
          chore("a", "Pack snacks", "20:00"),
          chore("b", "Tidy room"),
          chore("c", "Make coffee", "07:30"),
          chore("d", "Fold laundry", "20:30"),
        ])}
        activeScope="TODAY"
      />,
    );

    const headings = screen
      .getAllByRole("heading", { level: 4 })
      .map((h) => h.textContent);
    expect(headings).toEqual(["Morning", "Evening", "Any time"]);
    const evening = screen.getByRole("group", { name: "Evening" });
    expect(
      within(evening)
        .getAllByTestId("chore-title")
        .map((t) => t.textContent),
    ).toEqual(["Pack snacks", "Fold laundry"]);
  });

  it("shows no part-of-day headings when no chore has a time", () => {
    renderWithUser(
      <ChoreAssigneeGroup
        group={group([chore("a", "Tidy room"), chore("b", "Dishes")])}
        activeScope="TODAY"
      />,
    );
    expect(screen.queryAllByRole("heading", { level: 4 })).toHaveLength(0);
    expect(screen.getAllByTestId("chore-title")).toHaveLength(2);
  });
});
