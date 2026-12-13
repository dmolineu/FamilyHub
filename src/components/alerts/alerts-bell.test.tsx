import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { AlertsBell } from "@/components/alerts/alerts-bell";
import { FamilyProgressRings } from "@/components/home/components/family-progress-rings";
import { useAppStore } from "@/stores";
import { server, setupMswServer } from "@/test/mocks/server";
import {
  render,
  renderWithUser,
  screen,
  seedFamilyStore,
} from "@/test/test-utils";

setupMswServer();

describe("AlertsBell & FamilyProgressRings", () => {
  beforeEach(() => {
    seedFamilyStore({
      name: "Test Family",
      members: [
        { id: "mom-1", name: "Mom", color: "coral", role: "PARENT" },
        { id: "maya-1", name: "Maya", color: "teal", role: "KID" },
      ],
    });
    useAppStore.setState({ activeModule: null, isApprovalsOpen: false });
  });

  it("shows badge count on AlertsBell and opens global approvals on tap", async () => {
    server.use(
      http.get("*/api/alerts", () =>
        HttpResponse.json({
          data: {
            alerts: [
              {
                id: "pending-approvals",
                kind: "PENDING_APPROVALS",
                severity: "action",
                audience: "PARENT",
                title: "2 waiting for parent approval",
                detail: "1 chore · 1 point request",
                count: 2,
                action: "OPEN_APPROVALS",
                memberId: null,
              },
            ],
            memberProgress: [],
            totalCount: 1,
            parentAttentionCount: 2,
            overflowAttentionCount: 0,
          },
          message: "",
        }),
      ),
    );

    const { user } = renderWithUser(<AlertsBell />);

    expect(await screen.findByTestId("alerts-bell-badge")).toHaveTextContent(
      "1",
    );

    await user.click(screen.getByTestId("alerts-bell-button"));
    const approvalBtn = await screen.findByRole("button", {
      name: /2 waiting for parent approval/i,
    });
    await user.click(approvalBtn);

    expect(useAppStore.getState().isApprovalsOpen).toBe(true);
  });

  it("renders per-kid daily progress rings with chore count and stars", async () => {
    server.use(
      http.get("*/api/alerts", () =>
        HttpResponse.json({
          data: {
            alerts: [],
            memberProgress: [
              {
                memberId: "maya-1",
                name: "Maya",
                color: "teal",
                avatarUrl: null,
                hat: null,
                role: "KID",
                choresDone: 2,
                choresTotal: 3,
                choresRemaining: 1,
                stars: 14,
                rewardGoalReached: false,
                gamesUnlocked: false,
              },
            ],
            totalCount: 0,
            parentAttentionCount: 0,
            overflowAttentionCount: 0,
          },
          message: "",
        }),
      ),
    );

    render(<FamilyProgressRings />);

    expect(
      await screen.findByTestId("family-progress-rings"),
    ).toBeInTheDocument();
    expect(screen.getByText("Maya")).toBeInTheDocument();
    expect(screen.getByText("2/3 done · 1 left")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
  });
});
