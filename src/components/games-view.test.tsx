import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreensaverIdle } from "@/hooks";
import { AGENT_URL } from "@/lib/games-agent";
import type {
  ChorePoints,
  FamilyMember,
  GameBestScore,
  GameSession,
  GameSettings,
} from "@/lib/types";
import { useAppStore, useScreensaverStore } from "@/stores";
import { useDisplayStore } from "@/stores/display-store";
import { useParentGraceStore } from "@/stores/parent-grace-store";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  act,
  fireEvent,
  getTestQueryClient,
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { GamesView } from "./games-view";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

const SETTINGS: GameSettings = {
  enabled: true,
  pointsPerBlock: 1,
  blockMinutes: 3,
  allowedHoursEnabled: false,
  allowedFrom: null,
  allowedUntil: null,
  dailyCapEnabled: false,
  dailyCapMinutes: null,
  choresFirst: false,
  pinToStart: false,
  maxPointsPerSession: 15,
};

function session(minutes: number, endsInMs: number): GameSession {
  return {
    id: "s1",
    memberId: "maya",
    memberName: "Maya",
    minutes,
    points: minutes / 3,
    game: null,
    startedAt: new Date(Date.now() - 1000).toISOString(),
    endsAt: new Date(Date.now() + endsInMs).toISOString(),
  };
}

/** A parent's session with no time limit: the server sends no end time. */
function noLimit(memberId: string): GameSession {
  const name = MEMBERS.find((m) => m.id === memberId)?.name ?? "Mom";
  return {
    id: "s2",
    memberId,
    memberName: name,
    minutes: 0,
    points: 0,
    game: null,
    startedAt: new Date(Date.now() - 1000).toISOString(),
  };
}

describe("GamesView", () => {
  let settings: GameSettings;
  let points: ChorePoints[];
  let active: GameSession[];
  let started: Array<Record<string, unknown>>;
  let scores: GameBestScore[];
  let endedBy: string[];

  // A parent's own game needs that parent's PIN (user, 2026-12-09); the server's
  // unlock turns Mom's 2468 into the pass the start request carries.
  const MOM_PASS = { approverMemberId: "mom", pin: "pp_mom" };
  async function enterMomsPin(user: {
    keyboard: (text: string) => Promise<void>;
  }) {
    expect(await screen.findByLabelText(/Mom's PIN/)).toBeInTheDocument();
    await user.keyboard("2468");
  }

  beforeEach(() => {
    useParentGraceStore.setState({ grace: null });
    settings = { ...SETTINGS };
    points = [
      { memberId: "mom", memberName: "Mom", role: "PARENT", points: 0 },
      { memberId: "maya", memberName: "Maya", role: "KID", points: 12 },
    ];
    active = [];
    started = [];
    scores = [];
    endedBy = [];
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    server.use(
      http.get(`${API_BASE}/games/settings`, () =>
        HttpResponse.json({ data: settings, message: "" }),
      ),
      http.get(`${API_BASE}/games/sessions/active`, () =>
        HttpResponse.json({ data: active, message: "" }),
      ),
      http.get(`${API_BASE}/games/scores`, () =>
        HttpResponse.json({ data: scores, message: "" }),
      ),
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({ data: points, message: "" }),
      ),
      http.get(`${API_BASE}/rewards`, () =>
        HttpResponse.json({ data: { rewards: [], waiting: [] }, message: "" }),
      ),
      http.post(`${API_BASE}/games/sessions`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        started.push(body);
        const made = body.unlimited
          ? noLimit(String(body.memberId))
          : session(Number(body.minutes), Number(body.minutes) * 60_000);
        active = [made];
        return HttpResponse.json({ data: made, message: "" }, { status: 201 });
      }),
      http.post(`${API_BASE}/family/unlock`, async ({ request }) => {
        const body = (await request.json()) as { pin: string };
        return body.pin === "2468"
          ? HttpResponse.json({
              data: { pass: "pp_mom", expiresAt: "2099-01-01T00:00:00Z" },
              message: "Unlocked",
            })
          : HttpResponse.json(
              { message: "Wrong PIN for Mom. 4 tries left." },
              { status: 403 },
            );
      }),
      // Like the API since 2026-12-12: only the session's own player (or a parent's
      // pass) may end it; anything else is a 403.
      http.post(`${API_BASE}/games/sessions/:id/end`, ({ params, request }) => {
        const own = active.find((s) => s.id === params.id);
        const memberId = new URL(request.url).searchParams.get("memberId");
        if (!own || memberId !== own.memberId) {
          return HttpResponse.json(
            { message: "A parent's PIN is needed." },
            { status: 403 },
          );
        }
        endedBy.push(memberId);
        active = [];
        return new HttpResponse(null, { status: 204 });
      }),
    );
  });

  it("buys play time for a kid, then opens the game they pick under a countdown", async () => {
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));

    expect(await screen.findByText("Maya has 12 points")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /15 minutes, 5 points/ }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /45 minutes, 15 points/ }),
    ).toBeDisabled();
    await user.click(
      screen.getByRole("button", { name: /30 minutes, 10 points/ }),
    );

    await waitFor(() =>
      expect(started).toEqual([{ memberId: "maya", minutes: 30 }]),
    );
    await user.click(
      await screen.findByRole("button", { name: /Memory Match/ }),
    );

    const player = await screen.findByRole("dialog", {
      name: "Maya is playing Memory Match",
    });
    expect(within(player).getByText(/^(30:00|29:5\d)$/)).toBeInTheDocument();
    expect(
      within(player).getAllByRole("button", { name: /^Card/ }).length,
    ).toBeGreaterThan(0);
  });

  it("sells 2, 5, 10 or 15 points of play: 4 to 30 minutes at 1 point per 2", async () => {
    settings = { ...SETTINGS, blockMinutes: 2 };
    points = [
      { memberId: "maya", memberName: "Maya", role: "KID", points: 40 },
    ];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));

    const lengths = (
      await screen.findAllByRole("button", { name: /minutes, \d+ points/ })
    ).map((b) => b.getAttribute("aria-label"));
    expect(lengths).toEqual([
      "4 minutes, 2 points",
      "10 minutes, 5 points",
      "20 minutes, 10 points",
      "30 minutes, 15 points",
    ]);
  });

  it("offers nothing above the family's most points a session", async () => {
    settings = { ...SETTINGS, blockMinutes: 2, maxPointsPerSession: 10 };
    points = [
      { memberId: "maya", memberName: "Maya", role: "KID", points: 40 },
    ];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));

    await screen.findByRole("button", { name: "20 minutes, 10 points" });
    expect(
      screen.queryByRole("button", { name: "30 minutes, 15 points" }),
    ).not.toBeInTheDocument();
  });

  it("plays over the whole screen, solid, with a big countdown", async () => {
    active = [session(15, 10 * 60_000)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(
      await screen.findByRole("button", { name: /Memory Match/ }),
    );

    const player = await screen.findByRole("dialog", {
      name: "Maya is playing Memory Match",
    });
    // Rendered at the top of the page, so the app's header and side nav can't sit over it,
    // on a solid base, so a theme pack's see-through background doesn't let them show through.
    expect(player.parentElement).toBe(document.body);
    expect(player).toHaveClass("bg-white", "dark:bg-black");
    expect(
      within(player).getByRole("timer", { name: "Time left" }),
    ).toHaveClass("text-5xl");
    expect(
      within(player).getByRole("heading", {
        name: /Maya is playing Memory Match/,
      }),
    ).toHaveClass("text-3xl");
  });

  it("plays at once after buying, before the list of running sessions catches up", async () => {
    server.use(
      http.post(`${API_BASE}/games/sessions`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        // The server made it, but the running list hasn't refreshed yet.
        const made = session(
          Number(body.minutes),
          Number(body.minutes) * 60_000,
        );
        return HttpResponse.json({ data: made, message: "" }, { status: 201 });
      }),
    );
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(
      await screen.findByRole("button", { name: /15 minutes, 5 points/ }),
    );
    await user.click(
      await screen.findByRole("button", { name: /Memory Match/ }),
    );

    expect(
      await screen.findByRole("dialog", {
        name: "Maya is playing Memory Match",
      }),
    ).toBeInTheDocument();
  });

  it("loads an action game the first time it is picked", async () => {
    active = [session(15, 10 * 60_000)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(await screen.findByRole("button", { name: /Mole Bop/ }));

    const player = await screen.findByRole("dialog", {
      name: "Maya is playing Mole Bop",
    });
    expect(
      await within(player).findByRole("button", { name: "Start" }),
    ).toBeInTheDocument();
    expect(
      within(player).getByRole("button", { name: "Mute sound" }),
    ).toBeInTheDocument();
  });

  it("offers Pupdoku, the puppy puzzle, and opens it on its board sizes", async () => {
    active = [session(15, 10 * 60_000)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(await screen.findByRole("button", { name: /Pupdoku/ }));

    const player = await screen.findByRole("dialog", {
      name: "Maya is playing Pupdoku",
    });
    expect(
      await within(player).findByRole("button", { name: /5 × 5 Easy/ }),
    ).toBeInTheDocument();
  });

  it("parents play free: 15 to 60 minutes, whatever their points", async () => {
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Mom/ }));

    const lengths = (
      await screen.findAllByRole("button", { name: /^\d+ minutes, free$/ })
    ).map((b) => b.getAttribute("aria-label"));
    expect(lengths).toEqual([
      "15 minutes, free",
      "30 minutes, free",
      "45 minutes, free",
      "60 minutes, free",
    ]);
    await user.click(screen.getByRole("button", { name: "30 minutes, free" }));
    await enterMomsPin(user);
    await waitFor(() =>
      expect(started).toEqual([{ memberId: "mom", minutes: 30, ...MOM_PASS }]),
    );
  });

  it("a parent's game asks for the PIN even right after that parent unlocked", async () => {
    // The user, 2026-12-09: games always ask parents, with no 5-minute shortcut,
    // so a kid can't start Mom's free game just after she approved chores.
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
      expiresAt: Date.now() + 300_000,
    });
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Mom/ }));
    await user.click(
      await screen.findByRole("button", { name: "15 minutes, free" }),
    );
    expect(await screen.findByLabelText(/Mom's PIN/)).toBeInTheDocument();
    expect(screen.queryByText(/Going ahead as Mom/)).not.toBeInTheDocument();
    expect(started).toEqual([]);
  });

  it("a parent's own game waits for that parent's PIN, even when kids need none", async () => {
    // Parents play free, so a kid tapping Mom must not get free time.
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Mom/ }));
    await user.click(
      await screen.findByRole("button", { name: "15 minutes, free" }),
    );
    expect(await screen.findByLabelText(/Mom's PIN/)).toBeInTheDocument();
    expect(started).toEqual([]);
    await user.keyboard("1111");
    expect(await screen.findByText(/Wrong PIN/)).toBeInTheDocument();
    expect(started).toEqual([]);
  });

  it("parents can pick any number of minutes with + and −", async () => {
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Mom/ }));

    const picker = await screen.findByRole("group", { name: "Other length" });
    expect(within(picker).getByText("45 minutes")).toBeInTheDocument();
    await user.click(
      within(picker).getByRole("button", { name: "5 more minutes" }),
    );
    await user.click(
      within(picker).getByRole("button", { name: "5 more minutes" }),
    );
    await user.click(
      within(picker).getByRole("button", { name: "5 fewer minutes" }),
    );
    await user.click(
      within(picker).getByRole("button", { name: "Play 50 minutes, free" }),
    );
    await enterMomsPin(user);
    await waitFor(() =>
      expect(started).toEqual([{ memberId: "mom", minutes: 50, ...MOM_PASS }]),
    );
  });

  it("the other-length picker stops at an hour", async () => {
    // User, 2026-12-14: every session is at most an hour; time is added at the end.
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Mom/ }));
    const picker = await screen.findByRole("group", { name: "Other length" });
    const more = within(picker).getByRole("button", { name: "5 more minutes" });
    for (let i = 0; i < 5; i++) {
      if (!(more as HTMLButtonElement).disabled) await user.click(more);
    }
    expect(within(picker).getByText("60 minutes")).toBeInTheDocument();
    expect(more).toBeDisabled();
  });

  it("nobody gets a no-time-limit choice any more", async () => {
    // User, 2026-12-14: a forgotten no-limit session let anyone play as a parent.
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Mom/ }));
    await screen.findByRole("button", { name: "15 minutes, free" });
    expect(
      screen.queryByRole("button", { name: /No time limit/ }),
    ).not.toBeInTheDocument();
  });

  it("kids get no time-limit or other-length choices", async () => {
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await screen.findByRole("button", { name: /15 minutes, 5 points/ });
    expect(
      screen.queryByRole("button", { name: /No time limit/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Other length" }),
    ).not.toBeInTheDocument();
  });

  it("stopping ends the session for good", async () => {
    active = [session(15, 10 * 60_000)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(await screen.findByRole("button", { name: /Bubble Pop/ }));
    await user.click(
      await screen.findByRole("button", { name: "Stop playing" }),
    );
    await user.click(screen.getByRole("button", { name: "Stop now" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("Who is playing?")).toBeInTheDocument();
    expect(screen.queryByText(/was stopped/)).not.toBeInTheDocument();
    // Ended as the session's own player, which is what the API asks for.
    expect(endedBy).toEqual(["maya"]);
  });

  it("says so and stays in the game when the stop is refused", async () => {
    // User, 2026-12-14: "Stop now" did nothing on the wall (a silent 403).
    active = [session(15, 10 * 60_000)];
    server.use(
      http.post(`${API_BASE}/games/sessions/:id/end`, () =>
        HttpResponse.json({ message: "No." }, { status: 403 }),
      ),
    );
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(await screen.findByRole("button", { name: /Bubble Pop/ }));
    await user.click(
      await screen.findByRole("button", { name: "Stop playing" }),
    );
    await user.click(screen.getByRole("button", { name: "Stop now" }));

    expect(
      await screen.findByText("Couldn't stop. Try again?"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Maya is playing Bubble Pop" }),
    ).toBeInTheDocument();
  });

  it("goes straight back to the games when a kid still has time", async () => {
    active = [session(15, 10 * 60_000)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));

    expect(
      await screen.findByText(/Maya has 10 minutes left/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Slide & Merge/ }),
    ).toBeInTheDocument();
    expect(started).toEqual([]);
  });

  it("says time's up when the session runs out", async () => {
    active = [session(15, 1500)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(
      await screen.findByRole("button", { name: /Four in a Row/ }),
    );

    expect(
      await screen.findByText("Time's up!", {}, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it("with adding time off, says time's up and goes back to Home", async () => {
    // User, 2026-12-14: "If disabled the game just ends and they go back to the main hub page."
    settings = { ...SETTINGS, addTimeEnabled: false };
    useAppStore.setState({ activeModule: "games" });
    active = [session(15, 1500)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(
      await screen.findByRole("button", { name: /Four in a Row/ }),
    );
    expect(
      await screen.findByText("Time's up!", {}, { timeout: 4000 }),
    ).toBeInTheDocument();

    // The server drops a session once it is over; the minute refresh brings that.
    active = [];
    await getTestQueryClient().invalidateQueries({
      queryKey: ["games", "active"],
    });

    expect(screen.getByText("Time's up!")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Add/ }),
    ).not.toBeInTheDocument();
    await waitFor(
      () => expect(useAppStore.getState().activeModule).toBeNull(),
      {
        timeout: 6000,
      },
    );
  });

  it("goes back to the start, and says why, when another screen stops the session", async () => {
    active = [session(15, 10 * 60_000)];
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(await screen.findByRole("button", { name: /Bubble Pop/ }));
    await screen.findByRole("dialog", { name: "Maya is playing Bubble Pop" });

    active = [];
    await getTestQueryClient().invalidateQueries({
      queryKey: ["games", "active"],
    });

    expect(await screen.findByText("Who is playing?")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Maya's game time was stopped.",
    );
  });

  it("starts the screensaver after the usual idle time even with a game open", async () => {
    function WithScreensaver() {
      useScreensaverIdle(true);
      return <GamesView />;
    }
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      useScreensaverStore.setState({ delay: 1, isActive: false });
      active = [session(15, 10 * 60_000)];
      const { user } = renderWithUser(<WithScreensaver />);
      await user.click(await screen.findByRole("button", { name: /Maya/ }));
      await user.click(
        await screen.findByRole("button", { name: /Memory Match/ }),
      );
      await screen.findByRole("dialog", {
        name: "Maya is playing Memory Match",
      });

      act(() => {
        vi.advanceTimersByTime(60_000);
      });
      expect(useScreensaverStore.getState().isActive).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("high scores", () => {
    const best = (
      memberId: string,
      memberName: string,
      game: string,
      score: number,
    ): GameBestScore => ({
      memberId,
      memberName,
      game,
      score,
      achievedAt: "2026-12-01T01:00:00Z",
    });

    it("lists the family's best three in each game before anyone plays", async () => {
      scores = [
        best("mom", "Mom", "bubble-pop", 200),
        best("maya", "Maya", "bubble-pop", 150),
        best("dad", "Dad", "bubble-pop", 90),
        best("zed", "Zed", "bubble-pop", 10),
        best("maya", "Maya", "slide-merge", 512),
      ];
      renderWithUser(<GamesView />);

      const board = await screen.findByRole("region", { name: "High scores" });
      const bubble = within(board).getByRole("list", { name: "Bubble Pop" });
      expect(
        within(bubble)
          .getAllByRole("listitem")
          .map((li) => li.textContent),
      ).toEqual(["Mom 200", "Maya 150", "Dad 90"]);
      expect(
        within(board).getByRole("list", { name: "Slide & Merge" }),
      ).toHaveTextContent("Maya 512");
    });

    it("shows no board until someone has a score", async () => {
      renderWithUser(<GamesView />);
      await screen.findByText("Who is playing?");
      expect(
        screen.queryByRole("region", { name: "High scores" }),
      ).not.toBeInTheDocument();
    });

    it("shows the score to beat, and the player's own best, on each game", async () => {
      active = [session(15, 10 * 60_000)];
      scores = [
        best("mom", "Mom", "bubble-pop", 200),
        best("maya", "Maya", "bubble-pop", 150),
        best("maya", "Maya", "slide-merge", 512),
      ];
      const { user } = renderWithUser(<GamesView />);
      await user.click(await screen.findByRole("button", { name: /Maya/ }));

      expect(
        await screen.findByRole("button", { name: /Bubble Pop/ }),
      ).toHaveTextContent("Top: Mom 200 · Yours: 150");
      expect(
        screen.getByRole("button", { name: /Slide & Merge/ }),
      ).toHaveTextContent("Top: you, 512");
      expect(
        screen.getByRole("button", { name: /Memory Match/ }),
      ).not.toHaveTextContent("Top:");
    });
  });

  it("asks a parent's PIN when the family wants one, for kids only", async () => {
    settings = { ...SETTINGS, pinToStart: true };
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(
      await screen.findByRole("button", { name: /15 minutes, 5 points/ }),
    );

    expect(
      await screen.findByText("A parent's OK to play"),
    ).toBeInTheDocument();
    expect(started).toEqual([]);
  });

  it("shows why the server said no", async () => {
    server.use(
      http.post(`${API_BASE}/games/sessions`, () =>
        HttpResponse.json(
          { message: "Games open at 3:00 PM." },
          { status: 409 },
        ),
      ),
    );
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(
      await screen.findByRole("button", { name: /15 minutes, 5 points/ }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Games open at 3:00 PM.",
    );
  });

  describe("play anyway", () => {
    // A kids' limit (chores first, the daily cap, the hours) said no; a parent's PIN
    // lets the kid play anyway, points still paid (user, 2026-12-10).
    beforeEach(() => {
      server.use(
        http.post(`${API_BASE}/games/sessions`, async ({ request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          started.push(body);
          if (!body.parentOverride) {
            return HttpResponse.json(
              {
                message: "Maya has chores to finish first.",
                code: "KID_LIMIT",
              },
              { status: 409 },
            );
          }
          const made = session(Number(body.minutes), 60_000);
          active = [made];
          return HttpResponse.json(
            { data: made, message: "" },
            { status: 201 },
          );
        }),
      );
    });

    async function blockedAtFifteenMinutes(user: {
      click: (element: Element) => Promise<void>;
    }) {
      await user.click(await screen.findByRole("button", { name: /Maya/ }));
      await user.click(
        await screen.findByRole("button", { name: /15 minutes, 5 points/ }),
      );
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Maya has chores to finish first.",
      );
    }

    it("lets a parent's PIN start the game past the kids' limit", async () => {
      const { user } = renderWithUser(<GamesView />);
      await blockedAtFifteenMinutes(user);

      await user.click(
        screen.getByRole("button", { name: "Play anyway with a parent's PIN" }),
      );
      expect(
        await screen.findByText("A parent's OK to play anyway"),
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Mom/ }));
      await enterMomsPin(user);

      await waitFor(() =>
        expect(started.at(-1)).toEqual({
          memberId: "maya",
          minutes: 15,
          parentOverride: true,
          ...MOM_PASS,
        }),
      );
      expect(await screen.findByText(/Pupdoku/)).toBeInTheDocument();
    });

    it("asks for the PIN even right after a parent unlocked", async () => {
      useParentGraceStore.getState().start({
        approverMemberId: "mom",
        approverName: "Mom",
        pin: "pp_mom",
        expiresAt: Date.now() + 300_000,
      });
      const { user } = renderWithUser(<GamesView />);
      await blockedAtFifteenMinutes(user);
      await user.click(
        screen.getByRole("button", { name: "Play anyway with a parent's PIN" }),
      );
      await user.click(await screen.findByRole("button", { name: /Mom/ }));

      expect(await screen.findByLabelText(/Mom's PIN/)).toBeInTheDocument();
      expect(screen.queryByText(/Going ahead as Mom/)).not.toBeInTheDocument();
      expect(started).toHaveLength(1);
    });
  });

  it("offers no 'play anyway' for a no a parent can't lift", async () => {
    server.use(
      http.post(`${API_BASE}/games/sessions`, () =>
        HttpResponse.json(
          { message: "Maya has 2 points free; 15 minutes cost 5." },
          { status: 409 },
        ),
      ),
    );
    const { user } = renderWithUser(<GamesView />);
    await user.click(await screen.findByRole("button", { name: /Maya/ }));
    await user.click(
      await screen.findByRole("button", { name: /15 minutes, 5 points/ }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("points free");
    expect(
      screen.queryByRole("button", { name: /Play anyway/ }),
    ).not.toBeInTheDocument();
  });

  it("says when games are switched off", async () => {
    settings = { ...SETTINGS, enabled: false };
    renderWithUser(<GamesView />);
    expect(
      await screen.findByText(/Games are switched off/),
    ).toBeInTheDocument();
  });

  describe("console games on the wall", () => {
    afterEach(() => useDisplayStore.setState({ mode: "standard" }));

    it("lists the wall's console games and hands a paid session to the helper", async () => {
      useDisplayStore.setState({ mode: "wall" });
      active = [session(30, 20 * 60_000)];
      let played: unknown;
      let playing = true;
      server.use(
        http.get(`${AGENT_URL}/games`, () =>
          HttpResponse.json({
            systems: [
              {
                id: "snes",
                name: "Super Nintendo",
                games: [{ id: "snes/Bomber.sfc", title: "Super Bomber Party" }],
              },
            ],
          }),
        ),
        http.post(`${AGENT_URL}/play`, async ({ request }) => {
          played = await request.json();
          return HttpResponse.json({
            title: "Super Bomber Party",
            endsAt: active[0].endsAt,
          });
        }),
        http.get(`${AGENT_URL}/status`, () => HttpResponse.json({ playing })),
      );
      const { user } = renderWithUser(<GamesView />);
      await user.click(await screen.findByRole("button", { name: /Maya/ }));
      await user.click(
        await screen.findByRole("button", { name: /Super Bomber Party/ }),
      );

      await waitFor(() =>
        expect(played).toEqual({ sessionId: "s1", game: "snes/Bomber.sfc" }),
      );
      expect(
        await screen.findByRole("dialog", {
          name: "Maya is playing Super Bomber Party on the screen",
        }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Select and Start together/)).toBeInTheDocument();
      // User, 2026-12-10: a touch way out, and the locked game menu.
      expect(
        screen.getByText(/top-right corner of the screen for 3 seconds/),
      ).toBeInTheDocument();
      expect(screen.getByText(/Home button/)).toBeInTheDocument();

      playing = false;
      expect(
        await screen.findByText(/Pick a game/, {}, { timeout: 5000 }),
      ).toBeInTheDocument();
    });

    it("says it is getting the console games, then offers another try when it can't", async () => {
      useDisplayStore.setState({ mode: "wall" });
      active = [session(30, 20 * 60_000)];
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let works = false;
      server.use(
        http.get(`${AGENT_URL}/games`, async () => {
          await held;
          if (!works) return HttpResponse.json({}, { status: 500 });
          return HttpResponse.json({
            systems: [
              {
                id: "nes",
                name: "NES",
                games: [{ id: "nes/B.nes", title: "Bubble Party" }],
              },
            ],
          });
        }),
      );
      const { user } = renderWithUser(<GamesView />);
      await user.click(await screen.findByRole("button", { name: /Maya/ }));
      expect(
        await screen.findByText("Getting the console games…"),
      ).toBeInTheDocument();

      release();
      expect(
        await screen.findByText("The console games didn't load."),
      ).toBeInTheDocument();

      works = true;
      await user.click(screen.getByRole("button", { name: "Try again" }));
      expect(
        await screen.findByRole("button", { name: /Bubble Party/ }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText("The console games didn't load."),
      ).not.toBeInTheDocument();
    });

    it("Stop on the console screen ends the session as its own player", async () => {
      useDisplayStore.setState({ mode: "wall" });
      active = [session(30, 20 * 60_000)];
      server.use(
        http.get(`${AGENT_URL}/games`, () =>
          HttpResponse.json({
            systems: [
              {
                id: "snes",
                name: "Super Nintendo",
                games: [{ id: "snes/Bomber.sfc", title: "Super Bomber Party" }],
              },
            ],
          }),
        ),
        http.post(`${AGENT_URL}/play`, () =>
          HttpResponse.json({
            title: "Super Bomber Party",
            endsAt: active[0].endsAt,
          }),
        ),
        http.get(`${AGENT_URL}/status`, () =>
          HttpResponse.json({ playing: true }),
        ),
        http.post(`${AGENT_URL}/stop`, () => HttpResponse.json({})),
      );
      const { user } = renderWithUser(<GamesView />);
      await user.click(await screen.findByRole("button", { name: /Maya/ }));
      await user.click(
        await screen.findByRole("button", { name: /Super Bomber Party/ }),
      );
      await screen.findByRole("dialog", {
        name: "Maya is playing Super Bomber Party on the screen",
      });
      await user.click(screen.getByRole("button", { name: "Stop playing" }));

      await waitFor(() => expect(endedBy).toEqual(["maya"]));
    });

    it("shows each console game's box art, and its title alone when there is none", async () => {
      // User, 2026-12-10: covers make the picker easier for the younger kids.
      useDisplayStore.setState({ mode: "wall" });
      active = [session(30, 20 * 60_000)];
      server.use(
        http.get(`${AGENT_URL}/games`, () =>
          HttpResponse.json({
            systems: [
              {
                id: "nes",
                name: "NES",
                games: [
                  { id: "nes/Duck Tales (USA).nes", title: "Duck Tales" },
                  { id: "nes/Odd.nes", title: "Odd" },
                ],
              },
            ],
          }),
        ),
      );
      const { user } = renderWithUser(<GamesView />);
      await user.click(await screen.findByRole("button", { name: /Maya/ }));
      const duck = await screen.findByRole("button", { name: "Duck Tales" });
      const odd = screen.getByRole("button", { name: "Odd" });
      const cover = duck.querySelector("img");
      expect(cover).toHaveAttribute(
        "src",
        `${AGENT_URL}/art/nes/Duck%20Tales%20(USA).nes`,
      );
      // The title is the name; the picture is decoration.
      expect(cover).toHaveAttribute("alt", "");
      fireEvent.error(odd.querySelector("img") as HTMLImageElement);
      expect(odd.querySelector("img")).toBeNull();
      expect(odd).toHaveTextContent("Odd");
      expect(duck.querySelector("img")).not.toBeNull();
    });

    it("never calls the helper away from the wall", async () => {
      active = [session(30, 20 * 60_000)];
      let asked = 0;
      server.use(
        http.get(`${AGENT_URL}/games`, () => {
          asked++;
          return HttpResponse.json({ systems: [] });
        }),
      );
      const { user } = renderWithUser(<GamesView />);
      await user.click(await screen.findByRole("button", { name: /Maya/ }));
      await screen.findByRole("button", { name: /Memory Match/ });
      expect(asked).toBe(0);
    });
  });
});
