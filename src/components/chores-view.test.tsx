import { within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ChoresBoard,
  CreateChoreTemplateRequest,
  UpdateChoreTemplateRequest,
  UpdateCurrentPeriodCompletionRequest,
} from "@/lib/types";
import { useAppStore, useParentGraceStore, useThemeStore } from "@/stores";
import {
  API_BASE,
  seedMockChoresBoard,
  server,
  setupMswServer,
} from "@/test/mocks/server";
import {
  render,
  renderWithUser,
  screen,
  seedFamilyStore,
  typeAndWait,
  waitFor,
  waitForMemberSelected,
} from "@/test/test-utils";
import { ChoresView } from "./chores-view";

const viewport = vi.hoisted(() => ({
  isMobile: false,
  isLargeScreen: false,
}));
const mockToast = vi.hoisted(() => vi.fn());

vi.mock("@/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks")>();
  return {
    ...actual,
    useIsMobile: () => viewport.isMobile,
    useIsLargeScreen: () => viewport.isLargeScreen,
  };
});

vi.mock("@/components/ui/toaster", () => ({
  toast: (...args: unknown[]) => mockToast(...args),
}));

const STALE_PERIOD_MESSAGE = "Chore period is stale. Refresh and try again.";

function emptyChoresBoard(): ChoresBoard {
  return {
    timezone: "America/Los_Angeles",
    today: {
      scope: "TODAY",
      periodStartDate: "2026-05-17",
      periodEndDate: "2026-05-17",
      summary: { total: 0, completed: 0, remaining: 0 },
      assignees: [],
    },
    thisWeek: {
      scope: "THIS_WEEK",
      periodStartDate: "2026-05-17",
      periodEndDate: "2026-05-23",
      summary: { total: 0, completed: 0, remaining: 0 },
      assignees: [],
    },
    thisMonth: {
      scope: "THIS_MONTH",
      periodStartDate: "2026-05-01",
      periodEndDate: "2026-05-31",
      summary: { total: 0, completed: 0, remaining: 0 },
      assignees: [],
    },
  };
}

function sampleChoresBoard(): ChoresBoard {
  return {
    timezone: "America/Los_Angeles",
    today: {
      scope: "TODAY",
      periodStartDate: "2026-05-17",
      periodEndDate: "2026-05-17",
      summary: { total: 1, completed: 0, remaining: 1 },
      assignees: [
        {
          member: { id: "leo", name: "Leo", color: "coral" },
          summary: { total: 1, completed: 0, remaining: 1 },
          chores: [
            {
              templateId: "brush-teeth-id",
              title: "Brush teeth",
              cadence: "DAILY",
              assignedToMemberId: "leo",
              completed: false,
              completedAt: null,
            },
          ],
        },
      ],
    },
    thisWeek: {
      scope: "THIS_WEEK",
      periodStartDate: "2026-05-17",
      periodEndDate: "2026-05-23",
      summary: { total: 1, completed: 0, remaining: 1 },
      assignees: [
        {
          member: { id: "leo", name: "Leo", color: "coral" },
          summary: { total: 1, completed: 0, remaining: 1 },
          chores: [
            {
              templateId: "trash-id",
              title: "Take out trash",
              cadence: "WEEKLY",
              assignedToMemberId: "leo",
              completed: false,
              completedAt: null,
            },
          ],
        },
      ],
    },
    thisMonth: {
      scope: "THIS_MONTH",
      periodStartDate: "2026-05-01",
      periodEndDate: "2026-05-31",
      summary: { total: 1, completed: 1, remaining: 0 },
      assignees: [
        {
          member: { id: "maya", name: "Maya", color: "teal" },
          summary: { total: 1, completed: 1, remaining: 0 },
          chores: [
            {
              templateId: "fridge-id",
              title: "Deep clean fridge",
              cadence: "MONTHLY",
              assignedToMemberId: "maya",
              completed: true,
              completedAt: "2026-05-10T09:00:00Z",
            },
          ],
        },
      ],
    },
  };
}

describe("ChoresView", () => {
  setupMswServer();

  beforeEach(() => {
    viewport.isMobile = false;
    viewport.isLargeScreen = false;
    mockToast.mockClear();
    useAppStore.setState({ activeModule: "chores" });
    useThemeStore.getState().showPerson(null);
    useParentGraceStore.getState().end(null);
    seedFamilyStore({
      members: [
        { id: "leo", name: "Leo", color: "coral" },
        { id: "maya", name: "Maya", color: "teal" },
      ],
    });
  });

  it("navigates to the dedicated Rewards screen when tapping a kid's points pill", async () => {
    server.use(
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({
          data: [
            { memberId: "maya", memberName: "Maya", role: "KID", points: 12 },
          ],
          message: "",
        }),
      ),
    );
    seedMockChoresBoard(sampleChoresBoard());
    const { user } = renderWithUser(<ChoresView />);
    await user.click(await screen.findByRole("button", { name: /maya/i }));
    expect(useAppStore.getState().activeModule).toBe("rewards");
  });

  it("counts asks for rewards, points and movies in the number waiting for a parent", async () => {
    server.use(
      http.get(`${API_BASE}/chores/approvals/count`, () =>
        HttpResponse.json({
          data: {
            count: 2,
            rewardRequests: 1,
            pointRequests: 1,
            movieAsks: 3,
          },
          message: "",
        }),
      ),
    );
    renderWithUser(<ChoresView />);
    expect(
      await screen.findByRole("button", { name: "7 to approve" }),
    ).toBeInTheDocument();
  });

  it("disables creating a recurring routine while the board is loading", () => {
    server.use(
      http.get(`${API_BASE}/chores/board`, () => new Promise(() => undefined)),
    );

    render(<ChoresView />);

    expect(
      screen.getByRole("button", { name: /add recurring chore/i }),
    ).toBeDisabled();
    expect(screen.getByText("Loading chores...")).toBeVisible();
  });

  it("keeps recurring routine creation unavailable when the board fails to load", async () => {
    server.use(
      http.get(`${API_BASE}/chores/board`, () =>
        HttpResponse.json(
          { message: "Could not load chores" },
          { status: 500 },
        ),
      ),
    );
    const { user } = renderWithUser(<ChoresView />);

    expect(
      await screen.findByText("Could not load chores. Try again in a moment."),
    ).toBeVisible();
    const addButton = screen.getByRole("button", {
      name: /add recurring chore/i,
    });

    expect(addButton).toBeDisabled();
    await user.click(addButton);

    expect(
      screen.queryByRole("dialog", { name: "New Chore" }),
    ).not.toBeInTheDocument();
  });

  it("shows one person at a time on mobile, with a tab for each", async () => {
    viewport.isMobile = true;
    seedMockChoresBoard(sampleChoresBoard());

    const { user } = renderWithUser(<ChoresView />);

    const tabs = await screen.findByRole("tablist", { name: "Whose chores" });
    expect(screen.getByRole("region", { name: "Leo's chores" })).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Maya's chores" }),
    ).not.toBeInTheDocument();

    await user.click(within(tabs).getByRole("tab", { name: /maya/i }));
    expect(screen.getByRole("region", { name: "Maya's chores" })).toBeVisible();
  });

  it("gives each person a column on larger screens, with today, this week and this month inside", async () => {
    seedMockChoresBoard(sampleChoresBoard());

    render(<ChoresView />);

    const leo = await screen.findByRole("region", { name: "Leo's chores" });
    expect(within(leo).getByText("Brush teeth")).toBeVisible();
    expect(
      within(leo).getByRole("button", { name: "This week, 1 left" }),
    ).toBeVisible();
    expect(within(leo).getByText("Take out trash")).toBeVisible();
    const maya = screen.getByRole("region", { name: "Maya's chores" });
    expect(
      within(maya).getByRole("button", { name: "This month, all done" }),
    ).toBeVisible();
  });

  it("shows a family-level empty state when no recurring routines exist anywhere", async () => {
    seedMockChoresBoard(emptyChoresBoard());

    render(<ChoresView />);

    expect(await screen.findByText("No recurring chores yet")).toBeVisible();
  });

  it("says when a person has nothing today, and folds finished chores away", async () => {
    seedMockChoresBoard(sampleChoresBoard());

    const { user } = renderWithUser(<ChoresView />);

    const maya = await screen.findByRole("region", { name: "Maya's chores" });
    expect(within(maya).getByText("No chores today.")).toBeVisible();
    const month = within(maya).getByRole("button", {
      name: "This month, all done",
    });
    expect(month).toHaveAttribute("aria-expanded", "false");
    await user.click(month);
    await user.click(within(maya).getByRole("button", { name: "Done (1)" }));
    expect(screen.getByText("Deep clean fridge")).toBeVisible();
    expect(screen.getByTestId("chore-row-fridge-id")).toHaveClass(
      "bg-muted/40",
    );
  });

  it("creates a weekly recurring routine with activeFrom from the board", async () => {
    let capturedCreateBody: CreateChoreTemplateRequest | null = null;
    server.use(
      http.post(`${API_BASE}/chores/templates`, async ({ request }) => {
        capturedCreateBody =
          (await request.json()) as CreateChoreTemplateRequest;
        return HttpResponse.json(
          {
            data: [
              {
                id: "trash-id",
                title: "Take out trash",
                assignedToMemberId: "leo",
                cadence: "WEEKLY",
                activeFrom: "2026-05-17",
                archived: false,
                createdAt: "2026-05-17T09:00:00Z",
                updatedAt: "2026-05-17T09:00:00Z",
              },
            ],
          },
          { status: 201 },
        );
      }),
    );
    seedMockChoresBoard(emptyChoresBoard());
    const { user } = renderWithUser(<ChoresView />);

    await user.click(
      await screen.findByRole("button", { name: /add recurring chore/i }),
    );
    await user.click(await screen.findByRole("button", { name: "Leo" }));
    await waitForMemberSelected("Leo");
    await typeAndWait(
      user,
      screen.getByLabelText(/chore name/i),
      "Take out trash",
    );
    await user.click(screen.getByRole("button", { name: "Weekly" }));
    await typeAndWait(user, screen.getByLabelText("Points"), "2");
    await user.click(screen.getByRole("button", { name: /save chore/i }));

    await waitFor(() => {
      expect(capturedCreateBody).toEqual({
        title: "Take out trash",
        assignedToMemberIds: ["leo"],
        cadence: "WEEKLY",
        daysOfWeek: [],
        activeFrom: "2026-05-17",
        points: 2,
      });
    });
  });

  it("lists chores for anyone first and asks who did one before completing it", async () => {
    let capturedCompletionBody: UpdateCurrentPeriodCompletionRequest | null =
      null;
    server.use(
      http.put(
        `${API_BASE}/chores/templates/:id/current-period-completion`,
        async ({ request }) => {
          capturedCompletionBody =
            (await request.json()) as UpdateCurrentPeriodCompletionRequest;
          return HttpResponse.json({
            data: {
              scope: "TODAY",
              periodStartDate: "2026-05-17",
              periodEndDate: "2026-05-17",
              item: {
                templateId: "dog",
                title: "Feed the dog",
                cadence: "DAILY",
                assignedToMemberId: null,
                completed: true,
                completedAt: "2026-05-17T09:30:00Z",
                completedByMemberId: "maya",
              },
            },
          });
        },
      ),
    );
    const board = emptyChoresBoard();
    board.today = {
      ...board.today,
      summary: { total: 1, completed: 0, remaining: 1 },
      assignees: [
        {
          member: null,
          summary: { total: 1, completed: 0, remaining: 1 },
          chores: [
            {
              templateId: "dog",
              title: "Feed the dog",
              cadence: "DAILY",
              assignedToMemberId: null,
              completed: false,
              completedAt: null,
              completedByMemberId: null,
            },
          ],
        },
      ],
    };
    seedMockChoresBoard(board);
    const { user } = renderWithUser(<ChoresView />);

    expect(
      await screen.findByRole("heading", { name: "Anyone" }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /mark feed the dog complete/i }),
    );
    const chooser = await screen.findByRole("group", {
      name: /who completed feed the dog/i,
    });
    await user.click(within(chooser).getByRole("button", { name: "Maya" }));

    await waitFor(() => {
      expect(capturedCompletionBody).toEqual({
        scope: "TODAY",
        periodStartDate: "2026-05-17",
        completedByMemberId: "maya",
      });
    });
    await user.click(await screen.findByRole("button", { name: "Done (1)" }));
    expect(await screen.findByText("Done by Maya")).toBeInTheDocument();
  });

  it("completes and uncompletes a routine for the current period", async () => {
    let capturedCompletionBody: UpdateCurrentPeriodCompletionRequest | null =
      null;
    let capturedUncompletionBody: UpdateCurrentPeriodCompletionRequest | null =
      null;
    server.use(
      http.put(
        `${API_BASE}/chores/templates/brush-teeth-id/current-period-completion`,
        async ({ request }) => {
          capturedCompletionBody =
            (await request.json()) as UpdateCurrentPeriodCompletionRequest;
          return HttpResponse.json({
            data: {
              scope: "TODAY",
              periodStartDate: "2026-05-17",
              periodEndDate: "2026-05-17",
              item: {
                templateId: "brush-teeth-id",
                title: "Brush teeth",
                cadence: "DAILY",
                assignedToMemberId: "leo",
                completed: true,
                completedAt: "2026-05-17T09:30:00Z",
              },
            },
          });
        },
      ),
      http.delete(
        `${API_BASE}/chores/templates/brush-teeth-id/current-period-completion`,
        async ({ request }) => {
          capturedUncompletionBody =
            (await request.json()) as UpdateCurrentPeriodCompletionRequest;
          return HttpResponse.json({
            data: {
              scope: "TODAY",
              periodStartDate: "2026-05-17",
              periodEndDate: "2026-05-17",
              item: {
                templateId: "brush-teeth-id",
                title: "Brush teeth",
                cadence: "DAILY",
                assignedToMemberId: "leo",
                completed: false,
                completedAt: null,
              },
            },
          });
        },
      ),
    );
    seedMockChoresBoard(sampleChoresBoard());
    const { user } = renderWithUser(<ChoresView />);

    await user.click(
      await screen.findByRole("button", {
        name: /mark brush teeth complete/i,
      }),
    );

    await waitFor(() => {
      expect(capturedCompletionBody).toEqual({
        scope: "TODAY",
        periodStartDate: "2026-05-17",
      });
    });
    await user.click(
      (await screen.findAllByRole("button", { name: "Done (1)" }))[0],
    );
    await waitFor(() => {
      expect(screen.getByTestId("chore-row-brush-teeth-id")).toHaveClass(
        "bg-muted/40",
      );
    });

    await user.click(
      screen.getByRole("button", { name: /mark brush teeth incomplete/i }),
    );

    await waitFor(() => {
      expect(capturedUncompletionBody).toEqual({
        scope: "TODAY",
        periodStartDate: "2026-05-17",
      });
    });
  });

  describe("approvals and points", () => {
    const PARENT_AND_KID = [
      {
        id: "mom",
        name: "Mom",
        color: "coral" as const,
        role: "PARENT" as const,
        hasPin: true,
      },
      {
        id: "maya",
        name: "Maya",
        color: "teal" as const,
        role: "KID" as const,
      },
    ];

    function boardWithMayasFridge(status: "PENDING" | "APPROVED"): ChoresBoard {
      const board = sampleChoresBoard();
      board.thisMonth.assignees[0].chores[0] = {
        ...board.thisMonth.assignees[0].chores[0],
        completedByMemberId: "maya",
        status,
        points: 5,
      };
      return board;
    }

    beforeEach(() => {
      seedFamilyStore({ members: PARENT_AND_KID });
    });

    it("approves a kid's waiting chore and gives points right on the board in Parent mode", async () => {
      let decided: unknown = null;
      let adjusted: unknown = null;
      server.use(
        http.post(`${API_BASE}/chores/approvals/pending`, () =>
          HttpResponse.json({
            data: [
              {
                completionId: "completion-fridge",
                choreTemplateId: "fridge-id",
                choreTitle: "Deep clean fridge",
                memberId: "maya",
                memberName: "Maya",
                completedAt: "2026-05-10T09:00:00Z",
                periodStartDate: "2026-05-01",
                periodEndDate: "2026-05-31",
                points: 5,
              },
            ],
          }),
        ),
        http.post(`${API_BASE}/chores/approvals`, async ({ request }) => {
          decided = await request.json();
          return HttpResponse.json({ data: { approved: 1, rejected: 0 } });
        }),
        http.post(`${API_BASE}/chores/points/adjust`, async ({ request }) => {
          adjusted = await request.json();
          return HttpResponse.json({
            data: {
              memberId: "maya",
              memberName: "Maya",
              role: "KID",
              points: 10,
            },
          });
        }),
      );
      seedMockChoresBoard(boardWithMayasFridge("PENDING"));
      useParentGraceStore.getState().start({
        approverMemberId: "mom",
        approverName: "Mom",
        pin: "pp_pass",
        expiresAt: Date.now() + 300_000,
      });
      const { user } = renderWithUser(<ChoresView />);

      await user.click(
        await screen.findByRole("button", { name: /parent mode/i }),
      );
      await user.click(
        await screen.findByRole("button", {
          name: "Approve Deep clean fridge",
        }),
      );
      await waitFor(() =>
        expect(decided).toEqual({
          approverMemberId: "mom",
          pin: "pp_pass",
          approve: ["completion-fridge"],
        }),
      );

      await user.click(
        screen.getByRole("button", { name: "Give Maya 5 points" }),
      );
      await waitFor(() =>
        expect(adjusted).toEqual({
          approverMemberId: "mom",
          pin: "pp_pass",
          memberId: "maya",
          points: 5,
        }),
      );
    });

    it("says how many kids' chores are waiting for a parent", async () => {
      server.use(
        http.get(`${API_BASE}/chores/approvals/count`, () =>
          HttpResponse.json({ data: { count: 2 } }),
        ),
      );
      seedMockChoresBoard(sampleChoresBoard());
      render(<ChoresView />);

      expect(
        await screen.findByRole("button", { name: "2 to approve" }),
      ).toBeInTheDocument();
    });

    it("shows each kid's points", async () => {
      server.use(
        http.get(`${API_BASE}/chores/points`, () =>
          HttpResponse.json({
            data: [
              { memberId: "maya", memberName: "Maya", role: "KID", points: 12 },
              { memberId: "mom", memberName: "Mom", role: "PARENT", points: 3 },
            ],
          }),
        ),
      );
      seedMockChoresBoard(sampleChoresBoard());
      render(<ChoresView />);

      // Each column shows its person's points; someone without chores has no column.
      const maya = await screen.findByRole("region", { name: "Maya's chores" });
      expect(
        await within(maya).findByRole("button", {
          name: "Maya has 12 points. Open rewards",
        }),
      ).toBeVisible();
      expect(
        screen.queryByRole("region", { name: "Mom's chores" }),
      ).not.toBeInTheDocument();
    });

    it("asks a parent's PIN before taking back a kid's approved points", async () => {
      let body: UpdateCurrentPeriodCompletionRequest | null = null;
      server.use(
        http.delete(
          `${API_BASE}/chores/templates/fridge-id/current-period-completion`,
          async ({ request }) => {
            body =
              (await request.json()) as UpdateCurrentPeriodCompletionRequest;
            return HttpResponse.json({
              data: {
                scope: "THIS_MONTH",
                periodStartDate: "2026-05-01",
                periodEndDate: "2026-05-31",
                item: {
                  templateId: "fridge-id",
                  title: "Deep clean fridge",
                  cadence: "MONTHLY",
                  assignedToMemberId: "maya",
                  completed: false,
                  completedAt: null,
                  status: null,
                  points: 5,
                },
              },
            });
          },
        ),
      );
      seedMockChoresBoard(boardWithMayasFridge("APPROVED"));
      const { user } = renderWithUser(<ChoresView />);

      await user.click(
        await screen.findByRole("button", { name: /^This month/ }),
      );
      await user.click(await screen.findByRole("button", { name: "Done (1)" }));
      await user.click(
        await screen.findByRole("button", {
          name: /mark deep clean fridge incomplete/i,
        }),
      );
      expect(
        await screen.findByText("Who is taking the points back?"),
      ).toBeInTheDocument();
      expect(body).toBeNull();
      await user.click(screen.getByRole("button", { name: "Mom" }));
      await user.type(screen.getByLabelText("Mom's PIN"), "2468");

      await waitFor(() => {
        expect(body).toEqual({
          scope: "THIS_MONTH",
          periodStartDate: "2026-05-01",
          approverMemberId: "mom",
          pin: "2468",
        });
      });
    });

    it("lets a kid untick a chore that is still waiting, without a PIN", async () => {
      let body: UpdateCurrentPeriodCompletionRequest | null = null;
      server.use(
        http.delete(
          `${API_BASE}/chores/templates/fridge-id/current-period-completion`,
          async ({ request }) => {
            body =
              (await request.json()) as UpdateCurrentPeriodCompletionRequest;
            return HttpResponse.json({
              data: {
                scope: "THIS_MONTH",
                periodStartDate: "2026-05-01",
                periodEndDate: "2026-05-31",
                item: {
                  templateId: "fridge-id",
                  title: "Deep clean fridge",
                  cadence: "MONTHLY",
                  assignedToMemberId: "maya",
                  completed: false,
                  completedAt: null,
                },
              },
            });
          },
        ),
      );
      seedMockChoresBoard(boardWithMayasFridge("PENDING"));
      const { user } = renderWithUser(<ChoresView />);

      await user.click(
        await screen.findByRole("button", { name: /^This month/ }),
      );
      await user.click(await screen.findByRole("button", { name: "Done (1)" }));
      await user.click(
        await screen.findByRole("button", {
          name: /mark deep clean fridge incomplete/i,
        }),
      );

      await waitFor(() => {
        expect(body).toEqual({
          scope: "THIS_MONTH",
          periodStartDate: "2026-05-01",
        });
      });
    });
  });

  it("shows a recovery message when a current-period completion is stale", async () => {
    server.use(
      http.put(
        `${API_BASE}/chores/templates/brush-teeth-id/current-period-completion`,
        () =>
          HttpResponse.json({ message: STALE_PERIOD_MESSAGE }, { status: 400 }),
      ),
    );
    seedMockChoresBoard(sampleChoresBoard());
    const { user } = renderWithUser(<ChoresView />);

    await user.click(
      await screen.findByRole("button", {
        name: /mark brush teeth complete/i,
      }),
    );

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Chores were out of date",
          description: "Refreshing the board. Try that again.",
          variant: "destructive",
        }),
      );
    });
  });

  it("keeps the phone's one column as wide as the screen, however long a chore's title is", async () => {
    // A column sized by its content grows to its widest one-line title and runs
    // off the screen; on a phone it takes the screen's width and may shrink.
    viewport.isMobile = true;
    seedMockChoresBoard(sampleChoresBoard());
    renderWithUser(<ChoresView />);

    const column = await screen.findByRole("region", { name: "Leo's chores" });
    expect(column).toHaveClass("w-full", "min-w-0");
    expect(column).not.toHaveClass("min-w-[18rem]");
  });

  describe("ChoresView create action placement", () => {
    beforeEach(() => {
      viewport.isMobile = false;
    });

    it("shows a disabled Add recurring chore FAB on mobile that enables once the board loads", async () => {
      viewport.isMobile = true;
      seedMockChoresBoard(emptyChoresBoard());
      renderWithUser(<ChoresView />);
      // Query synchronously on the initial render: the board is still loading,
      // so the module-specific canCreate rule should render the FAB disabled.
      const fab = screen.getByRole("button", { name: "Add recurring chore" });
      // The floating action button is fixed-positioned; the desktop icon
      // button is not — this is what distinguishes the FAB from the old control.
      expect(fab).toHaveClass("fixed");
      expect(fab).toBeDisabled();
      // Once the board resolves, canCreate flips true and the FAB enables.
      await waitFor(() => expect(fab).toBeEnabled());
    });

    it("renders exactly one Add recurring chore control on desktop, not a FAB", async () => {
      viewport.isMobile = false;
      seedMockChoresBoard(emptyChoresBoard());
      renderWithUser(<ChoresView />);
      const controls = await screen.findAllByRole("button", {
        name: "Add recurring chore",
      });
      expect(controls).toHaveLength(1);
      // Desktop keeps the inline icon button, never the floating action button.
      expect(controls[0]).not.toHaveClass("fixed");
    });
  });

  it("archives a recurring routine from the row action", async () => {
    let capturedUpdateBody: UpdateChoreTemplateRequest | null = null;
    server.use(
      http.patch(
        `${API_BASE}/chores/templates/brush-teeth-id`,
        async ({ request }) => {
          capturedUpdateBody =
            (await request.json()) as UpdateChoreTemplateRequest;
          return HttpResponse.json({
            data: {
              id: "brush-teeth-id",
              title: "Brush teeth",
              assignedToMemberId: "leo",
              cadence: "DAILY",
              activeFrom: "2026-05-17",
              archived: true,
              createdAt: "2026-05-17T08:00:00Z",
              updatedAt: "2026-05-17T09:05:00Z",
            },
          });
        },
      ),
    );
    seedMockChoresBoard(sampleChoresBoard());
    const { user } = renderWithUser(<ChoresView />);

    await user.click(
      await screen.findByRole("button", { name: /archive brush teeth/i }),
    );

    await waitFor(() => {
      expect(capturedUpdateBody).toEqual({ archived: true });
    });
  });

  describe("ChoresView large screen (full-height board)", () => {
    beforeEach(() => {
      viewport.isLargeScreen = true;
    });

    it("renders full-height person columns that scroll inside", async () => {
      seedMockChoresBoard(sampleChoresBoard());

      render(<ChoresView />);

      const leo = await screen.findByRole("region", { name: "Leo's chores" });
      expect(leo).toHaveClass("min-h-0");
      expect(leo.querySelector('[data-slot="lane-body"]')).toHaveClass(
        "overflow-y-auto",
      );
    });

    it("completes a Today routine through the full-height board", async () => {
      let capturedCompletionBody: UpdateCurrentPeriodCompletionRequest | null =
        null;
      server.use(
        http.put(
          `${API_BASE}/chores/templates/brush-teeth-id/current-period-completion`,
          async ({ request }) => {
            capturedCompletionBody =
              (await request.json()) as UpdateCurrentPeriodCompletionRequest;
            return HttpResponse.json({
              data: {
                scope: "TODAY",
                periodStartDate: "2026-05-17",
                periodEndDate: "2026-05-17",
                item: {
                  templateId: "brush-teeth-id",
                  title: "Brush teeth",
                  cadence: "DAILY",
                  assignedToMemberId: "leo",
                  completed: true,
                  completedAt: "2026-05-17T09:30:00Z",
                },
              },
            });
          },
        ),
      );
      seedMockChoresBoard(sampleChoresBoard());
      const { user } = renderWithUser(<ChoresView />);

      await user.click(
        await screen.findByRole("button", {
          name: /mark brush teeth complete/i,
        }),
      );

      await waitFor(() => {
        expect(capturedCompletionBody).toEqual({
          scope: "TODAY",
          periodStartDate: "2026-05-17",
        });
      });
    });
  });

  describe("profile filtering and parent-only chore management", () => {
    beforeEach(() => {
      seedFamilyStore({
        members: [
          {
            id: "mom",
            name: "Mom",
            color: "coral",
            role: "PARENT",
            hasPin: true,
          },
          { id: "leo", name: "Leo", color: "blue", role: "KID", hasPin: false },
          {
            id: "maya",
            name: "Maya",
            color: "teal",
            role: "KID",
            hasPin: false,
          },
        ],
      });
    });

    it("filters chores to the loaded individual profile and hides chore management for kids", async () => {
      useThemeStore.getState().showPerson({
        memberId: "leo",
        selection: { kind: "builtin", id: "midnight" },
        lastActiveAt: Date.now(),
      });
      seedMockChoresBoard(sampleChoresBoard());

      renderWithUser(<ChoresView />);

      expect(
        await screen.findByRole("region", { name: "Leo's view" }),
      ).toHaveTextContent("Leo's chores and the ones anyone can do");
      expect(await screen.findByText("Brush teeth")).toBeVisible();
      // Maya's chores are hidden while Leo's profile is loaded.
      expect(screen.queryByText("Sweep kitchen")).not.toBeInTheDocument();
      // Kids cannot manage, add, edit, or archive chores.
      expect(
        screen.queryByRole("button", { name: /manage chores/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /add recurring chore/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /archive brush teeth/i }),
      ).not.toBeInTheDocument();
    });

    it("lets parents unlock Parent mode with their PIN to add, edit and remove chores and give points", async () => {
      seedMockChoresBoard(sampleChoresBoard());
      const { user } = renderWithUser(<ChoresView />);

      // Locked until parent enters PIN.
      expect(
        await screen.findByRole("button", { name: /parent mode/i }),
      ).toBeVisible();
      expect(
        screen.queryByRole("button", { name: /edit brush teeth/i }),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /parent mode/i }));
      await user.click(await screen.findByRole("button", { name: "Mom" }));
      await user.type(screen.getByLabelText("Mom's PIN"), "2468");

      expect(
        await screen.findByRole("button", { name: /add recurring chore/i }),
      ).toBeVisible();
      expect(
        screen.getByRole("button", { name: /edit brush teeth/i }),
      ).toBeVisible();
      expect(
        screen.getByRole("button", { name: /archive brush teeth/i }),
      ).toBeVisible();
      expect(
        screen.getByRole("button", { name: "Give Leo 5 points" }),
      ).toBeVisible();
      expect(
        screen.getByRole("button", { name: "Add a one-time job for Leo" }),
      ).toBeVisible();
    });

    it("opens Parent mode at once on a parent's trusted phone, whoever's chores are showing", async () => {
      seedMockChoresBoard(sampleChoresBoard());
      useParentGraceStore.getState().start({
        approverMemberId: "someone-else",
        approverName: "Mom",
        pin: "pp_phone",
        expiresAt: Date.now() + 300_000,
        fromPhone: true,
      });
      const { user } = renderWithUser(<ChoresView />);
      await user.click(
        await screen.findByRole("button", { name: /parent mode/i }),
      );
      expect(
        await screen.findByRole("button", { name: /add recurring chore/i }),
      ).toBeVisible();
      expect(screen.queryByText(/Enter a parent PIN/)).not.toBeInTheDocument();
    });
  });
});
