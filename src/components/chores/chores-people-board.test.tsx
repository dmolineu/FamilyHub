import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { ChoreBoardItem, ChoreScopeBoard, ChoresBoard } from "@/lib/types";
import {
  API_BASE,
  seedMockRewardShop,
  server,
  setupMswServer,
} from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  within,
} from "@/test/test-utils";
import { buildChoreLanes } from "./chore-lanes";
import { ChoresPeopleBoard } from "./chores-people-board";

const leo = { id: "leo", name: "Leo", color: "coral" as const };
const maya = { id: "maya", name: "Maya", color: "teal" as const };

function chore(
  id: string,
  title: string,
  assignedToMemberId: string | null,
  extra: Partial<ChoreBoardItem> = {},
): ChoreBoardItem {
  return {
    templateId: id,
    title,
    cadence: "DAILY",
    assignedToMemberId,
    completed: false,
    completedAt: null,
    ...extra,
  };
}

function scope(
  key: ChoreScopeBoard["scope"],
  assignees: ChoreScopeBoard["assignees"],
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
  today: scope("TODAY", [
    {
      member: null,
      summary: { total: 1, completed: 0, remaining: 1 },
      chores: [chore("dw", "Unload dishwasher", null)],
    },
    {
      member: leo,
      summary: { total: 2, completed: 1, remaining: 1 },
      chores: [
        chore("cat", "Feed the cat", "leo"),
        chore("bed", "Make bed", "leo", {
          completed: true,
          completedAt: "2026-05-17T08:00:00Z",
          status: "PENDING",
          completedByMemberId: "leo",
        }),
      ],
    },
    {
      member: maya,
      summary: { total: 1, completed: 0, remaining: 1 },
      chores: [chore("piano", "Piano 20 minutes", "maya")],
    },
  ]),
  thisWeek: scope("THIS_WEEK", [
    {
      member: leo,
      summary: { total: 1, completed: 0, remaining: 1 },
      chores: [chore("trash", "Take out trash", "leo", { cadence: "WEEKLY" })],
    },
  ]),
  thisMonth: scope("THIS_MONTH", []),
};

const lanes = buildChoreLanes(board, [leo, maya], null);

function renderBoard(
  props: Partial<Parameters<typeof ChoresPeopleBoard>[0]> = {},
) {
  return renderWithUser(
    <ChoresPeopleBoard
      board={board}
      lanes={lanes}
      isMobile={false}
      activeMemberId={null}
      onComplete={vi.fn()}
      onUncomplete={vi.fn()}
      {...props}
    />,
  );
}

describe("ChoresPeopleBoard", () => {
  setupMswServer();

  beforeEach(() => {
    seedFamilyStore({
      members: [
        { ...leo, role: "KID" },
        { ...maya, role: "KID" },
      ],
    });
    server.use(
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({
          data: [
            { memberId: "leo", memberName: "Leo", role: "KID", points: 12 },
            { memberId: "maya", memberName: "Maya", role: "KID", points: 3 },
          ],
          message: "",
        }),
      ),
    );
    seedMockRewardShop({
      rewards: [
        { id: "r1", title: "Movie pick", description: null, points: 20 },
      ],
      waiting: [],
    });
  });

  it("gives each person one column with what is left today, and Anyone last", () => {
    renderBoard();

    const columns = screen.getAllByRole("region", {
      name: /'s chores$|^Anyone$/,
    });
    expect(columns.map((c) => c.getAttribute("aria-label"))).toEqual([
      "Leo's chores",
      "Maya's chores",
      "Anyone",
    ]);
    const leoColumn = columns[0];
    expect(within(leoColumn).getByText("Feed the cat")).toBeVisible();
    expect(within(leoColumn).getByText("1 left today")).toBeVisible();
    // Done chores fold away so what is left stands out.
    expect(within(leoColumn).queryByText("Make bed")).not.toBeInTheDocument();
    expect(
      within(leoColumn).getByRole("button", { name: /done \(1\)/i }),
    ).toBeVisible();
    expect(within(columns[2]).getByText("Unload dishwasher")).toBeVisible();
  });

  it("shows this week's chores still to do under today's, with a count", async () => {
    const { user } = renderBoard();

    const leoColumn = screen.getByRole("region", { name: "Leo's chores" });
    const week = within(leoColumn).getByRole("button", {
      name: "This week, 1 left",
    });
    expect(week).toHaveAttribute("aria-expanded", "true");
    expect(within(leoColumn).getByText("Take out trash")).toBeVisible();
    await user.click(week);
    expect(
      within(leoColumn).queryByText("Take out trash"),
    ).not.toBeInTheDocument();
  });

  it("shows each person's points and what they are saving for", async () => {
    renderBoard();

    const leoColumn = screen.getByRole("region", { name: "Leo's chores" });
    expect(
      await within(leoColumn).findByRole("button", {
        name: "Leo has 12 points. Open rewards",
      }),
    ).toBeVisible();
    expect(within(leoColumn).getByText("8 more for Movie pick")).toBeVisible();
  });

  it("shows one person at a time on a phone, with a tab for each", async () => {
    const { user } = renderBoard({ isMobile: true });

    const tabs = screen.getByRole("tablist", { name: "Whose chores" });
    expect(
      within(tabs)
        .getAllByRole("tab")
        .map((t) => t.textContent),
    ).toEqual(["Leo1", "Maya1", "Anyone1"]);
    expect(screen.getByRole("region", { name: "Leo's chores" })).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Maya's chores" }),
    ).not.toBeInTheDocument();

    await user.click(within(tabs).getByRole("tab", { name: /maya/i }));
    expect(screen.getByRole("region", { name: "Maya's chores" })).toBeVisible();
  });

  it("keeps parent tools out of sight until Parent mode is on", () => {
    renderBoard();
    expect(
      screen.queryByRole("button", { name: "Give Leo 5 points" }),
    ).not.toBeInTheDocument();
  });

  it("gives Parent mode quick points, new chores and one-time jobs on each column", async () => {
    const onGive = vi.fn();
    const onAdd = vi.fn();
    const { user } = renderBoard({
      parent: {
        onGive,
        onAdd,
        completionFor: () => undefined,
        onDecide: vi.fn(),
        busy: false,
      },
    });

    const leoColumn = screen.getByRole("region", { name: "Leo's chores" });
    await user.click(
      within(leoColumn).getByRole("button", { name: "Give Leo 5 points" }),
    );
    expect(onGive).toHaveBeenCalledWith("leo", 5);
    await user.click(
      within(leoColumn).getByRole("button", { name: "Take 1 point from Leo" }),
    );
    expect(onGive).toHaveBeenCalledWith("leo", -1);
    await user.click(
      within(leoColumn).getByRole("button", {
        name: "Add a one-time job for Leo",
      }),
    );
    expect(onAdd).toHaveBeenCalledWith("leo", true);

    const anyone = screen.getByRole("region", { name: "Anyone" });
    expect(
      within(anyone).queryByRole("button", { name: /points/ }),
    ).not.toBeInTheDocument();
    await user.click(
      within(anyone).getByRole("button", { name: "Add a chore for anyone" }),
    );
    expect(onAdd).toHaveBeenCalledWith(null, false);
  });

  it("lets Parent mode approve a kid's ticked chore right in the column", async () => {
    const onDecide = vi.fn();
    const { user } = renderBoard({
      parent: {
        onGive: vi.fn(),
        onAdd: vi.fn(),
        completionFor: (c) =>
          c.templateId === "bed" ? "completion-1" : undefined,
        onDecide,
        busy: false,
      },
    });

    const leoColumn = screen.getByRole("region", { name: "Leo's chores" });
    // Waiting chores stay in view in Parent mode, so they can be decided on.
    expect(within(leoColumn).getByText("Make bed")).toBeVisible();
    await user.click(
      within(leoColumn).getByRole("button", { name: "Approve Make bed" }),
    );
    expect(onDecide).toHaveBeenCalledWith("completion-1", true);
    await user.click(
      within(leoColumn).getByRole("button", { name: "Not yet: Make bed" }),
    );
    expect(onDecide).toHaveBeenCalledWith("completion-1", false);
  });
});
