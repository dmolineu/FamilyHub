import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LEARN_STARTER_SITES } from "@/lib/learn-sites";
import type { FamilyMember, LearnSettings, LearnSite } from "@/lib/types";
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

  it("doesn't open sites on the wall yet: it has no way back from them", async () => {
    useDisplayStore.setState({ mode: "wall" });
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
