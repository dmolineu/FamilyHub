import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AGENT_URL } from "@/lib/games-agent";
import { useAppStore, useThemeStore } from "@/stores";
import { useDisplayStore } from "@/stores/display-store";
import { seedMockChoresBoard } from "@/test/mocks/handlers";
import { server, setupMswServer } from "@/test/mocks/server";
import { render, renderWithUser, screen } from "@/test/test-utils";
import { NavigationTabs } from "./navigation-tabs";

describe("NavigationTabs", () => {
  beforeEach(() => {
    useAppStore.setState({ activeModule: "calendar", isSidebarOpen: false });
    useThemeStore.getState().showPerson(null);
  });

  it("renders the desktop navigation rail", () => {
    render(<NavigationTabs />);

    expect(screen.getByRole("navigation")).toHaveClass("flex", "w-20");
  });

  it("fits every item on the wall without a scrollbar (user, 2026-12-12)", () => {
    render(<NavigationTabs />);
    const rail = screen.getByRole("navigation");
    // No scrollbar on the rail, and tighter spacing so all items fit the wall's height.
    expect(rail).toHaveClass("[scrollbar-width:none]", "gap-1", "py-3");
    const home = screen.getByRole("button", { name: "Home" });
    expect(home).toHaveClass("py-2");
    expect(home).not.toHaveClass("py-3");
  });

  it('names the rail "Primary" so the e2e waitForCalendarReady helper can find it', () => {
    // e2e/helpers/test-helpers.ts waitForCalendarReady() looks up
    // getByRole("navigation", { name: /primary/i }) to land on Calendar on
    // fresh desktop loads (activeModule now defaults to Home). Renaming this
    // label will silently break that e2e branch.
    render(<NavigationTabs />);

    expect(
      screen.getByRole("navigation", { name: /primary/i }),
    ).toBeInTheDocument();
  });

  it("offers Meals but not Recipes: Recipes lives inside Meals (user, 2026-12-13)", () => {
    render(<NavigationTabs />);

    expect(
      screen.getByRole("button", { name: /^meals$/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^recipes$/i }),
    ).not.toBeInTheDocument();
  });

  it("keeps Meals highlighted while the Recipes view shows", () => {
    useAppStore.setState({ activeModule: "recipes" });
    render(<NavigationTabs />);

    expect(screen.getByRole("button", { name: /^meals$/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("opens Meal Planning when Meals is tapped from the Recipes view", async () => {
    useAppStore.setState({ activeModule: "recipes" });
    const { user } = renderWithUser(<NavigationTabs />);

    await user.click(screen.getByRole("button", { name: /^meals$/i }));
    expect(useAppStore.getState().activeModule).toBe("meals");
  });

  it("renders Home as a first-class desktop destination", () => {
    useAppStore.setState({ activeModule: "calendar", isSidebarOpen: false });
    render(<NavigationTabs />);

    expect(screen.getByRole("button", { name: /^home$/i })).toBeInTheDocument();
  });

  it("marks Home active and switches to activeModule null", async () => {
    useAppStore.setState({ activeModule: "calendar", isSidebarOpen: false });
    const { user } = renderWithUser(<NavigationTabs />);

    await user.click(screen.getByRole("button", { name: /^home$/i }));

    expect(useAppStore.getState().activeModule).toBeNull();
    expect(screen.getByRole("button", { name: /^home$/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("offers Games on the rail", async () => {
    const { user } = renderWithUser(<NavigationTabs />);
    await user.click(screen.getByRole("button", { name: /games/i }));
    expect(useAppStore.getState().activeModule).toBe("games");
  });

  it("puts Sports directly below Games on the rail (user, 2026-12-13)", async () => {
    const { user } = renderWithUser(<NavigationTabs />);
    const labels = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);
    const games = labels.findIndex((label) => /^games$/i.test(label ?? ""));
    expect(games).toBeGreaterThan(-1);
    expect(labels[games + 1]).toMatch(/^sports$/i);
    await user.click(screen.getByRole("button", { name: /^sports$/i }));
    expect(useAppStore.getState().activeModule).toBe("sports");
  });

  it("puts Learn directly above Games and Photos directly below Sports (user, 2026-12-13)", async () => {
    const { user } = renderWithUser(<NavigationTabs />);
    const labels = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);
    const games = labels.findIndex((label) => /^games$/i.test(label ?? ""));
    const sports = labels.findIndex((label) => /^sports$/i.test(label ?? ""));
    expect(labels[games - 1]).toMatch(/^learn$/i);
    expect(labels[sports + 1]).toMatch(/^photos$/i);
    await user.click(screen.getByRole("button", { name: /^learn$/i }));
    expect(useAppStore.getState().activeModule).toBe("learn");
  });

  it("offers a Lock button at the bottom of the rail that opens the lock sheet", async () => {
    const { user } = renderWithUser(<NavigationTabs />);
    const lockBtn = screen.getByRole("button", { name: /^lock$/i });
    expect(lockBtn).toHaveClass("mt-auto");

    await user.click(lockBtn);
    expect(
      await screen.findByRole("heading", { name: /lock screen/i }),
    ).toBeInTheDocument();
  });

  // The wall's Power button (user, 2026-12-09): the Pi 5 has no sleep, so the
  // wall's own helper shuts it down; its power button starts it again.
  describe("Power (wall only)", () => {
    setupMswServer();
    afterEach(() => useDisplayStore.setState({ mode: "standard" }));

    function helper({ answers = true } = {}) {
      const calls: string[] = [];
      server.use(
        http.get(`${AGENT_URL}/status`, () =>
          answers
            ? HttpResponse.json({ playing: false })
            : HttpResponse.error(),
        ),
        http.post(`${AGENT_URL}/shutdown`, () => {
          calls.push("shutdown");
          return HttpResponse.json(
            { message: "Turning off." },
            { status: 202 },
          );
        }),
      );
      return calls;
    }

    it("is not offered off the wall, and never asks for the helper there", () => {
      render(<NavigationTabs />);
      expect(
        screen.queryByRole("button", { name: /^power$/i }),
      ).not.toBeInTheDocument();
    });

    it("is not offered on a wall screen without the helper", async () => {
      useDisplayStore.setState({ mode: "wall" });
      helper({ answers: false });
      render(<NavigationTabs />);
      await screen.findByRole("button", { name: /^lock$/i });
      await new Promise((r) => setTimeout(r, 50));
      expect(
        screen.queryByRole("button", { name: /^power$/i }),
      ).not.toBeInTheDocument();
    });

    it("sits just above Lock on the wall", async () => {
      useDisplayStore.setState({ mode: "wall" });
      helper();
      render(<NavigationTabs />);
      const power = await screen.findByRole("button", { name: /^power$/i });
      const lock = screen.getByRole("button", { name: /^lock$/i });
      expect(power.nextElementSibling).toBe(lock);
      expect(power).toHaveClass("mt-auto");
      expect(lock).not.toHaveClass("mt-auto");
    });

    it("asks first; Cancel leaves the screen on", async () => {
      useDisplayStore.setState({ mode: "wall" });
      const calls = helper();
      const { user } = renderWithUser(<NavigationTabs />);
      await user.click(await screen.findByRole("button", { name: /^power$/i }));
      expect(
        await screen.findByRole("dialog", {
          name: /turn off the wall screen/i,
        }),
      ).toHaveTextContent(/press the button on the Pi/i);
      await user.click(screen.getByRole("button", { name: /cancel/i }));
      expect(calls).toEqual([]);
    });

    // The explanation sat inside the dialog header, a row, so it became a wide
    // second column beside a squeezed title (user, 2026-12-10). It reads as one
    // block now: the title, then the explanation under it.
    it("puts the explanation under the question, not beside it", async () => {
      useDisplayStore.setState({ mode: "wall" });
      helper();
      const { user } = renderWithUser(<NavigationTabs />);
      await user.click(await screen.findByRole("button", { name: /^power$/i }));
      const title = await screen.findByRole("heading", {
        name: /turn off the wall screen/i,
      });
      const explanation = screen.getByText(/the screen goes dark/i);
      expect(title.parentElement).not.toContainElement(explanation);
      expect(
        title.compareDocumentPosition(explanation) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("turns the screen off when confirmed", async () => {
      useDisplayStore.setState({ mode: "wall" });
      const calls = helper();
      const { user } = renderWithUser(<NavigationTabs />);
      await user.click(await screen.findByRole("button", { name: /^power$/i }));
      await user.click(
        await screen.findByRole("button", { name: /^turn off$/i }),
      );
      expect(await screen.findByText(/turning off/i)).toBeInTheDocument();
      expect(calls).toEqual(["shutdown"]);
    });
  });

  it("puts Weather right under Calendar and opens it", async () => {
    const { user } = renderWithUser(<NavigationTabs />);

    const labels = screen
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(labels.indexOf("Weather")).toBe(labels.indexOf("Calendar") + 1);

    await user.click(screen.getByRole("button", { name: /^weather$/i }));
    expect(useAppStore.getState().activeModule).toBe("weather");
  });

  it("puts Rewards under Chores and Lists below Meals", () => {
    render(<NavigationTabs />);

    const labels = screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);
    expect(labels.indexOf("Rewards")).toBe(labels.indexOf("Chores") + 1);
    expect(labels.indexOf("Lists")).toBe(labels.indexOf("Meals") + 1);
  });

  describe("profile badges on Chores and Rewards", () => {
    setupMswServer();

    it("shows remaining chores on Chores and stars on Rewards only when an individual profile is loaded", async () => {
      seedMockChoresBoard({
        today: {
          scope: "TODAY",
          periodStartDate: "2026-12-12",
          periodEndDate: "2026-12-12",
          summary: { total: 2, completed: 0, remaining: 2 },
          assignees: [
            {
              member: { id: "maya", name: "Maya", color: "teal" },
              summary: { total: 2, completed: 0, remaining: 2 },
              chores: [
                {
                  templateId: "c1",
                  title: "Brush teeth",
                  cadence: "DAILY",
                  assignedToMemberId: "maya",
                  completed: false,
                  completedAt: null,
                },
                {
                  templateId: "c2",
                  title: "Make bed",
                  cadence: "DAILY",
                  assignedToMemberId: "maya",
                  completed: false,
                  completedAt: null,
                },
              ],
            },
          ],
        },
        thisWeek: {
          scope: "THIS_WEEK",
          periodStartDate: "2026-12-07",
          periodEndDate: "2026-12-13",
          summary: { total: 0, completed: 0, remaining: 0 },
          assignees: [],
        },
        thisMonth: {
          scope: "THIS_MONTH",
          periodStartDate: "2026-12-01",
          periodEndDate: "2026-12-31",
          summary: { total: 0, completed: 0, remaining: 0 },
          assignees: [],
        },
      });
      server.use(
        http.get("*/api/chores/points", () =>
          HttpResponse.json({
            data: [
              { memberId: "maya", memberName: "Maya", role: "KID", points: 17 },
            ],
            message: "",
          }),
        ),
        http.get("*/api/rewards", () =>
          HttpResponse.json({
            data: { rewards: [], waiting: [] },
            message: "",
          }),
        ),
      );

      // No profile loaded -> no badges.
      const { rerender } = render(<NavigationTabs />);
      expect(
        screen.queryByTestId("chores-remaining-badge"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("rewards-stars-badge"),
      ).not.toBeInTheDocument();

      // Load Maya's profile -> Chores shows 2 left, Rewards shows 17 stars.
      useThemeStore.getState().showPerson({
        memberId: "maya",
        selection: { kind: "builtin", id: "midnight" },
        lastActiveAt: Date.now(),
      });
      rerender(<NavigationTabs />);
      const choresBadge = await screen.findByTestId("chores-remaining-badge");
      expect(choresBadge).toHaveTextContent("2");
      expect(choresBadge).toHaveClass("bg-red-600");

      const rewardsBadge = await screen.findByTestId("rewards-stars-badge");
      expect(rewardsBadge).toHaveTextContent("17");
      expect(rewardsBadge).toHaveClass("bg-blue-600");
    });
  });
});
