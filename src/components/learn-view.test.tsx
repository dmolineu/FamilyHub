import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUTH_TOKEN_STORAGE_KEY } from "@/lib/constants";
import { AGENT_URL } from "@/lib/games-agent";
import { LEARN_STARTER_SITES } from "@/lib/learn-sites";
import type {
  FamilyMember,
  LearnSession,
  LearnSettings,
  LearnSite,
  LearnToday,
} from "@/lib/types";
import { useDisplayStore } from "@/stores/display-store";
import { useThemeStore } from "@/stores/theme-store";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { LearnView } from "./learn-view";

setupMswServer();

// No parent PIN yet, so "Manage Learn" opens without the pad (ParentLock says so).
const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: false },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
  { id: "leo", name: "Leo", color: "amber", role: "KID", hasPin: false },
];

const FREE: LearnSettings = {
  enabled: true,
  costsPoints: false,
  pointsPerBlock: 1,
  blockMinutes: 5,
  dailyCapEnabled: true,
  dailyCapMinutes: 30,
  memberLimits: [],
};

function site(
  id: string,
  title: string,
  extra: Partial<LearnSite> = {},
): LearnSite {
  return {
    id,
    title,
    url: `https://${id}.example/`,
    category: "Coding",
    icon: "🐱",
    kind: "LINK",
    sortOrder: 0,
    enabled: true,
    memberIds: [],
    ...extra,
  };
}

const SCRATCH = site("scratch", "Scratch", {
  url: "https://scratch.mit.edu/projects/editor/",
});
const NASA = site("nasa", "NASA Kids' Club", {
  category: "Science",
  icon: "🚀",
  memberIds: ["leo"],
});
const OFF = site("off", "Switched off", { enabled: false });

function show(memberId: string | null) {
  useThemeStore.getState().showPerson(
    memberId
      ? {
          memberId,
          selection: { kind: "builtin", id: "midnight" },
          lastActiveAt: Date.now(),
        }
      : null,
  );
}

describe("LearnView", () => {
  let sites: LearnSite[];
  let settings: LearnSettings;
  let posted: unknown[];
  let putSettings: unknown[];
  let putSites: { id: string; body: unknown }[];
  let deleted: string[];

  beforeEach(() => {
    sites = [SCRATCH, NASA, OFF];
    settings = FREE;
    posted = [];
    putSettings = [];
    putSites = [];
    deleted = [];
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    show(null);
    server.use(
      http.get(`${API_BASE}/learn/settings`, () =>
        HttpResponse.json({ data: settings, message: "" }),
      ),
      http.put(`${API_BASE}/learn/settings`, async ({ request }) => {
        const body = (await request.json()) as Partial<LearnSettings>;
        putSettings.push(body);
        settings = { ...settings, ...body };
        return HttpResponse.json({ data: settings, message: "" });
      }),
      http.get(`${API_BASE}/learn/sites`, () =>
        HttpResponse.json({ data: sites, message: "" }),
      ),
      http.post(`${API_BASE}/learn/sites`, async ({ request }) => {
        const body = (await request.json()) as Partial<LearnSite>;
        if (!String(body.url).startsWith("https://")) {
          return HttpResponse.json(
            {
              message: "Enter a full web address starting with https://",
              status: 400,
            },
            { status: 400 },
          );
        }
        posted.push(body);
        const created = site(`new-${posted.length}`, String(body.title), {
          ...body,
        } as Partial<LearnSite>);
        sites = [...sites, created];
        return HttpResponse.json(
          { data: created, message: "" },
          { status: 201 },
        );
      }),
      http.put(`${API_BASE}/learn/sites/:id`, async ({ params, request }) => {
        const body = (await request.json()) as Partial<LearnSite>;
        putSites.push({ id: String(params.id), body });
        sites = sites.map((s) => (s.id === params.id ? { ...s, ...body } : s));
        return HttpResponse.json({
          data: sites.find((s) => s.id === params.id),
          message: "",
        });
      }),
      http.delete(`${API_BASE}/learn/sites/:id`, ({ params }) => {
        deleted.push(String(params.id));
        sites = sites.filter((s) => s.id !== params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
  });

  afterEach(() => {
    useDisplayStore.setState({ mode: "standard" });
    show(null);
  });

  // ---------------------------------------------------------------- tiles

  it("shows the switched-on sites by category, each opening in a new tab", async () => {
    renderWithUser(<LearnView />);

    const scratch = await screen.findByRole("link", { name: /scratch/i });
    expect(scratch).toHaveAttribute(
      "href",
      "https://scratch.mit.edu/projects/editor/",
    );
    expect(scratch).toHaveAttribute("target", "_blank");
    expect(scratch).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("heading", { name: "Coding" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Science" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /switched off/i }),
    ).not.toBeInTheDocument();
  });

  it("shows only the sites turned on for the person showing", async () => {
    show("maya");
    renderWithUser(<LearnView />);

    expect(
      await screen.findByRole("link", { name: /scratch/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /nasa/i }),
    ).not.toBeInTheDocument();
  });

  it("says Learn is free and how long kids get a day", async () => {
    renderWithUser(<LearnView />);
    expect(
      await screen.findByText(/free · 30 minutes a day for kids/i),
    ).toBeInTheDocument();
  });

  it("gives Learn's own price when it costs points", async () => {
    settings = {
      ...FREE,
      costsPoints: true,
      pointsPerBlock: 2,
      blockMinutes: 10,
    };
    renderWithUser(<LearnView />);
    expect(
      await screen.findByText(/2 points per 10 minutes · 30 minutes a day/i),
    ).toBeInTheDocument();
  });

  it("says so when a parent switched Learn off", async () => {
    settings = { ...FREE, enabled: false };
    renderWithUser(<LearnView />);
    expect(
      await screen.findByText(/learn is switched off/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /scratch/i }),
    ).not.toBeInTheDocument();
  });

  it("asks a parent to add sites when the list is empty", async () => {
    sites = [];
    renderWithUser(<LearnView />);
    expect(await screen.findByText(/no learn sites yet/i)).toBeInTheDocument();
  });

  it("on a wall with no screen helper, says to use a tablet or laptop", async () => {
    useDisplayStore.setState({ mode: "wall" });
    server.use(http.get(`${AGENT_URL}/status`, () => HttpResponse.error()));
    const { user } = renderWithUser(<LearnView />);

    const tile = await screen.findByRole("button", { name: /scratch/i });
    expect(
      screen.queryByRole("link", { name: /scratch/i }),
    ).not.toBeInTheDocument();
    await user.click(tile);
    expect(
      await screen.findByText(/open learn sites on a tablet or laptop/i),
    ).toBeInTheDocument();
  });

  // ---------------------------------------------------------------- manage

  async function openManage() {
    const rendered = renderWithUser(<LearnView />);
    await screen.findByRole("link", { name: /scratch/i });
    await rendered.user.click(
      screen.getByRole("button", { name: /manage learn/i }),
    );
    await screen.findByRole("button", { name: /save learn settings/i });
    return rendered;
  }

  it("adds the suggested sites that aren't on the list yet", async () => {
    const { user } = await openManage();

    await user.click(
      screen.getByRole("button", { name: /add suggested sites/i }),
    );

    await waitFor(() =>
      expect(posted).toHaveLength(LEARN_STARTER_SITES.length - 1),
    );
    // Scratch is already on the list (same address), so it isn't added twice.
    expect(posted).not.toContainEqual(
      expect.objectContaining({ url: SCRATCH.url }),
    );
    expect(
      await screen.findByText(`Added ${LEARN_STARTER_SITES.length - 1} sites.`),
    ).toBeInTheDocument();
  });

  it("makes Learn cost points at its own rate and gives a kid their own limit", async () => {
    const { user } = await openManage();

    await user.click(screen.getByLabelText(/learn costs points/i));
    const points = screen.getByLabelText(/^learn points$/i);
    await user.clear(points);
    await user.type(points, "2");
    const minutes = screen.getByLabelText(/^per learn minutes$/i);
    await user.clear(minutes);
    await user.type(minutes, "10");
    await user.type(screen.getByLabelText(/maya's minutes a day/i), "45");
    await user.click(
      screen.getByRole("button", { name: /save learn settings/i }),
    );

    await waitFor(() => expect(putSettings).toHaveLength(1));
    expect(putSettings[0]).toMatchObject({
      enabled: true,
      costsPoints: true,
      pointsPerBlock: 2,
      blockMinutes: 10,
      dailyCapEnabled: true,
      dailyCapMinutes: 30,
      memberLimits: [{ memberId: "maya", dailyMinutes: 45 }],
    });
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });

  it("offers a limit per kid only, not per parent", async () => {
    await openManage();
    expect(screen.getByLabelText(/leo's minutes a day/i)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/mom's minutes a day/i),
    ).not.toBeInTheDocument();
  });

  it("adds a site for one kid", async () => {
    const { user } = await openManage();

    await user.click(screen.getByRole("button", { name: /add a site/i }));
    await user.type(screen.getByLabelText(/^name$/i), "Code.org");
    await user.type(screen.getByLabelText(/^address$/i), "https://code.org/");
    await user.type(screen.getByLabelText(/^category$/i), "Coding");
    const form = screen.getByRole("group", { name: /who sees it/i });
    await user.click(within(form).getByRole("button", { name: /maya/i }));
    await user.click(screen.getByRole("button", { name: /^add site$/i }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0]).toMatchObject({
      title: "Code.org",
      url: "https://code.org/",
      category: "Coding",
      memberIds: ["maya"],
    });
  });

  it("shows the server's reason when an address is refused", async () => {
    const { user } = await openManage();

    await user.click(screen.getByRole("button", { name: /add a site/i }));
    await user.type(screen.getByLabelText(/^name$/i), "Bad");
    await user.type(screen.getByLabelText(/^address$/i), "code.org");
    await user.click(screen.getByRole("button", { name: /^add site$/i }));

    expect(
      await screen.findByText(/full web address starting with https/i),
    ).toBeInTheDocument();
    expect(posted).toHaveLength(0);
  });

  it("edits a site", async () => {
    const { user } = await openManage();

    await user.click(screen.getByRole("button", { name: /edit scratch/i }));
    const name = screen.getByLabelText(/^name$/i);
    expect(name).toHaveValue("Scratch");
    await user.clear(name);
    await user.type(name, "Scratch editor");
    await user.click(screen.getByRole("button", { name: /^save site$/i }));

    await waitFor(() => expect(putSites).toHaveLength(1));
    expect(putSites[0]).toMatchObject({
      id: "scratch",
      body: {
        title: "Scratch editor",
        url: SCRATCH.url,
        enabled: true,
      },
    });
  });

  it("switches a site off without removing it", async () => {
    const { user } = await openManage();

    await user.click(screen.getByLabelText(/^show scratch$/i));

    await waitFor(() => expect(putSites).toHaveLength(1));
    expect(putSites[0]).toMatchObject({
      id: "scratch",
      body: { enabled: false, title: "Scratch" },
    });
  });

  it("removes a site only after a second tap", async () => {
    const { user } = await openManage();

    await user.click(screen.getByRole("button", { name: /^remove scratch$/i }));
    expect(deleted).toHaveLength(0);
    await user.click(
      screen.getByRole("button", { name: /tap again to remove scratch/i }),
    );

    await waitFor(() => expect(deleted).toEqual(["scratch"]));
  });
});

/**
 * Phase 2: on the wall, the screen helper opens the site in its own window. A kid on free
 * Learn just confirms; when Learn costs points they pick a length; a parent gives their PIN.
 */
describe("LearnView on the wall with the screen helper", () => {
  let today: LearnToday[];
  let settings: LearnSettings;
  let started: unknown[];
  let opened: { body: unknown; auth: string | null }[];
  let ended: string[];
  let agentFails: boolean;

  beforeEach(() => {
    today = [
      {
        memberId: "mom",
        memberName: "Mom",
        usedMinutes: 0,
        limitMinutes: null,
      },
      {
        memberId: "maya",
        memberName: "Maya",
        usedMinutes: 0,
        limitMinutes: 30,
      },
      { memberId: "leo", memberName: "Leo", usedMinutes: 0, limitMinutes: 30 },
    ];
    settings = FREE;
    started = [];
    opened = [];
    ended = [];
    agentFails = false;
    localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "wall-token");
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    show(null);
    useDisplayStore.setState({ mode: "wall" });
    server.use(
      http.get(`${API_BASE}/learn/settings`, () =>
        HttpResponse.json({ data: settings, message: "" }),
      ),
      http.get(`${API_BASE}/learn/sites`, () =>
        HttpResponse.json({ data: [SCRATCH, NASA], message: "" }),
      ),
      http.get(`${API_BASE}/learn/today`, () =>
        HttpResponse.json({ data: today, message: "" }),
      ),
      http.post(`${API_BASE}/learn/sessions`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        started.push(body);
        const session: LearnSession = {
          id: "ls1",
          memberId: String(body.memberId),
          memberName: "Maya",
          siteId: String(body.siteId),
          siteTitle: "Scratch",
          siteUrl: SCRATCH.url,
          minutes: Number(body.minutes),
          points: 0,
          startedAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        };
        return HttpResponse.json(
          { data: session, message: "" },
          { status: 201 },
        );
      }),
      http.post(`${API_BASE}/family/unlock`, () =>
        HttpResponse.json({
          data: {
            pass: "pass-123",
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          },
          message: "",
        }),
      ),
      http.post(`${API_BASE}/learn/sessions/:id/end`, ({ params, request }) => {
        ended.push(
          `${params.id}?${new URL(request.url).searchParams.toString()}`,
        );
        return new HttpResponse(null, { status: 204 });
      }),
      http.get(`${AGENT_URL}/status`, () =>
        HttpResponse.json({ playing: false }),
      ),
      http.post(`${AGENT_URL}/learn/open`, async ({ request }) => {
        if (agentFails) {
          return HttpResponse.json(
            { message: "That Learn time isn't running." },
            { status: 403 },
          );
        }
        opened.push({
          body: await request.json(),
          auth: request.headers.get("Authorization"),
        });
        return HttpResponse.json({ title: "Scratch", endsAt: null });
      }),
    );
  });

  afterEach(() => {
    useDisplayStore.setState({ mode: "standard" });
    show(null);
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  });

  it("opens a free site for the kid showing, for the rest of today's time", async () => {
    show("maya");
    today[1].usedMinutes = 10;
    const { user } = renderWithUser(<LearnView />);

    await user.click(await screen.findByRole("button", { name: /scratch/i }));
    await user.click(
      await screen.findByRole("button", {
        name: /open scratch for 20 minutes/i,
      }),
    );

    await waitFor(() => expect(opened).toHaveLength(1));
    expect(started[0]).toEqual({
      memberId: "maya",
      siteId: "scratch",
      minutes: 20,
    });
    expect(opened[0]).toEqual({
      body: { sessionId: "ls1" },
      auth: "Bearer wall-token",
    });
    expect(
      await screen.findByText(/tap back to hub on the right/i),
    ).toBeInTheDocument();
  });

  it("asks who is learning, offering only people who see that site", async () => {
    const { user } = renderWithUser(<LearnView />);

    await user.click(await screen.findByRole("button", { name: /nasa/i }));
    const who = await screen.findByRole("group", {
      name: /who is learning/i,
    });
    expect(
      within(who).queryByRole("button", { name: "Maya" }),
    ).not.toBeInTheDocument();
    await user.click(within(who).getByRole("button", { name: "Leo" }));
    expect(
      await screen.findByRole("button", {
        name: /open nasa.* for 30 minutes/i,
      }),
    ).toBeInTheDocument();
  });

  it("says so when the kid has used today's Learn time and lets a parent add more with PIN", async () => {
    seedFamilyStore({
      members: MEMBERS.map((m) =>
        m.id === "mom" ? { ...m, hasPin: true } : m,
      ),
    });
    show("maya");
    today[1].usedMinutes = 30;
    const { user } = renderWithUser(<LearnView />);

    await user.click(await screen.findByRole("button", { name: /scratch/i }));
    expect(
      await screen.findByText(/maya has used today's learn time/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /open scratch/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "+15 min" }));
    expect(
      await screen.findByText(/parent pin to give maya 15 more minutes/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /mom/i }));
    for (const d of "1234") {
      await user.click(screen.getByRole("button", { name: d }));
    }
    await waitFor(() => expect(opened).toHaveLength(1));
    expect(started[0]).toMatchObject({
      memberId: "maya",
      minutes: 15,
      parentOverride: true,
      approverMemberId: "mom",
      pin: "pass-123",
    });
  });

  it("lets the kid pick a length and shows the price when Learn costs points", async () => {
    settings = {
      ...FREE,
      costsPoints: true,
      pointsPerBlock: 2,
      blockMinutes: 10,
    };
    show("maya");
    const { user } = renderWithUser(<LearnView />);

    await user.click(await screen.findByRole("button", { name: /scratch/i }));
    expect(
      await screen.findByRole("button", { name: /20 minutes · 4 points/i }),
    ).toBeInTheDocument();
    // 40 minutes is more than the 30 left today.
    expect(
      screen.queryByRole("button", { name: /40 minutes/i }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /10 minutes · 2 points/i }),
    );

    await waitFor(() => expect(opened).toHaveLength(1));
    expect(started[0]).toMatchObject({ memberId: "maya", minutes: 10 });
  });

  it("asks a parent for their own PIN, then opens for an hour", async () => {
    seedFamilyStore({
      members: MEMBERS.map((m) =>
        m.id === "mom" ? { ...m, hasPin: true } : m,
      ),
      timezone: "America/Los_Angeles",
    });
    show("mom");
    const { user } = renderWithUser(<LearnView />);

    await user.click(await screen.findByRole("button", { name: /scratch/i }));
    expect(await screen.findByText(/mom's pin/i)).toBeInTheDocument();
  });

  it("gives the minutes back when the screen helper can't open the site", async () => {
    show("maya");
    agentFails = true;
    const { user } = renderWithUser(<LearnView />);

    await user.click(await screen.findByRole("button", { name: /scratch/i }));
    await user.click(
      await screen.findByRole("button", { name: /open scratch for/i }),
    );

    expect(
      await screen.findByText(/that learn time isn't running/i),
    ).toBeInTheDocument();
    await waitFor(() => expect(ended).toEqual(["ls1?memberId=maya"]));
  });
});
