import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { ChorePoints, FamilyMember } from "@/lib/types";
import { useThemeStore } from "@/stores";
import { seedMockRewardShop } from "@/test/mocks/handlers";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, seedFamilyStore } from "@/test/test-utils";
import { RewardsView } from "./rewards-view";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

const POINTS: ChorePoints[] = [
  { memberId: "mom", memberName: "Mom", role: "PARENT", points: 0 },
  { memberId: "maya", memberName: "Maya", role: "KID", points: 25 },
];

describe("RewardsView", () => {
  beforeEach(() => {
    seedFamilyStore({ members: MEMBERS });
    useThemeStore.getState().showPerson(null);
    seedMockRewardShop({
      rewards: [
        {
          id: "r1",
          title: "Screen time",
          description: null,
          points: 20,
        },
      ],
      waiting: [],
    });
    server.use(
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({ data: POINTS, message: "" }),
      ),
    );
  });

  it("shows the family picker when no individual profile is loaded", async () => {
    renderWithUser(<RewardsView />);

    expect(
      await screen.findByRole("heading", { name: "Rewards", level: 1 }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("group", { name: "Who is choosing?" }),
    ).toBeInTheDocument();
  });

  it("shows only that person's stars and rewards when an individual kid profile is loaded", async () => {
    useThemeStore.getState().showPerson({
      memberId: "maya",
      selection: { kind: "builtin", id: "midnight" },
      lastActiveAt: Date.now(),
    });

    const { user } = renderWithUser(<RewardsView />);

    expect(
      await screen.findByRole("region", { name: "Maya's view" }),
    ).toHaveTextContent("Maya's points and the rewards Maya can get");
    expect(
      await screen.findByText("Maya has 25 points to spend"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Who is choosing?" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Manage rewards & points" }),
    ).not.toBeInTheDocument();

    // Tapping "Show everyone" clears the profile filter.
    await user.click(screen.getByRole("button", { name: "Show everyone" }));
    expect(
      await screen.findByRole("group", { name: "Who is choosing?" }),
    ).toBeInTheDocument();
  });
});
