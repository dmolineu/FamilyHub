import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  FamilyMember,
  MovieAsk,
  MovieNightMovie,
  SeerrMovie,
} from "@/lib/types";
import { useParentGraceStore } from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { MovieNightAsks } from "./movie-night-asks";
import { MovieNightPicker } from "./movie-night-picker";

setupMswServer();

const MOM: FamilyMember = {
  id: "mom",
  name: "Mom",
  color: "coral",
  role: "PARENT",
  hasPin: true,
};
const MAYA: FamilyMember = {
  id: "maya",
  name: "Maya",
  color: "teal",
  role: "KID",
};

const FOUND: SeerrMovie[] = [
  {
    tmdbId: 10719,
    title: "Elf",
    year: 2003,
    overview: null,
    status: "available",
    posterPath: "/elf.jpg",
  },
  {
    tmdbId: 30,
    title: "Elf Three",
    year: 2030,
    overview: null,
    status: "requested",
  },
  {
    tmdbId: 20,
    title: "Elf Again",
    year: 2004,
    overview: "More elves.",
    status: "none",
  },
];

function waitingAsk(extra: Partial<MovieAsk> = {}): MovieAsk {
  return {
    id: "a1",
    tmdbId: 20,
    title: "Elf Again",
    year: 2004,
    askedByMemberId: "maya",
    status: "WAITING",
    createdAt: "2026-12-14T20:00:00Z",
    decidedAt: null,
    ...extra,
  };
}

interface Sent {
  path: string;
  body: unknown;
  pass: string | null;
}

function setUp({
  asks = [] as MovieAsk[],
  askStatus = "WAITING" as MovieAsk["status"],
  searchFails = false,
} = {}) {
  const sent: Sent[] = [];
  const queries: string[] = [];
  server.use(
    http.get(`${API_BASE}/movie-night/asks/search`, ({ request }) => {
      queries.push(new URL(request.url).searchParams.get("query") ?? "");
      if (searchFails) {
        return HttpResponse.json(
          { message: "Seerr didn't answer." },
          { status: 503 },
        );
      }
      return HttpResponse.json({ data: FOUND, message: "" });
    }),
    http.get(`${API_BASE}/movie-night/asks`, () =>
      HttpResponse.json({ data: asks, message: "" }),
    ),
    http.post(`${API_BASE}/movie-night/asks`, async ({ request }) => {
      const body = await request.json();
      sent.push({
        path: "/asks",
        body,
        pass: request.headers.get("X-Parent-Pass"),
      });
      return HttpResponse.json(
        {
          data: waitingAsk({ id: "new", status: askStatus }),
          message: "",
        },
        { status: 201 },
      );
    }),
    http.post(
      `${API_BASE}/movie-night/asks/:id/:decision`,
      ({ params, request }) => {
        sent.push({
          path: `/asks/${params.id}/${params.decision}`,
          body: null,
          pass: request.headers.get("X-Parent-Pass"),
        });
        return HttpResponse.json({
          data: waitingAsk({
            status: params.decision === "approve" ? "SENT" : "DECLINED",
          }),
          message: "",
        });
      },
    ),
  );
  return { sent, queries };
}

async function search(user: ReturnType<typeof renderWithUser>["user"]) {
  await user.type(screen.getByLabelText("Movie to look for"), "elf");
  await user.click(screen.getByRole("button", { name: "Search" }));
}

describe("MovieNightAsks", () => {
  beforeEach(() => {
    seedFamilyStore({ members: [MOM, MAYA] });
  });

  afterEach(() => {
    useParentGraceStore.getState().end(null);
  });

  it("finds movies and says which the family has or asked for", async () => {
    const { queries } = setUp();
    const { user } = renderWithUser(<MovieNightAsks />);
    await search(user);

    expect(await screen.findByText("Elf Again (2004)")).toBeInTheDocument();
    expect(queries).toEqual(["elf"]);
    expect(screen.getByText("On Plex already")).toBeInTheDocument();
    expect(screen.getByText("Asked for already")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ask for Elf" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ask for Elf Again" }),
    ).toBeInTheDocument();
  });

  it("shows each found movie's poster, and a film icon without one", async () => {
    setUp();
    const asked: string[] = [];
    server.use(
      http.get(`${API_BASE}/movie-night/asks/poster`, ({ request }) => {
        asked.push(new URL(request.url).searchParams.get("path") ?? "");
        return new HttpResponse(new Uint8Array([1, 2, 3]), {
          headers: { "Content-Type": "image/jpeg" },
        });
      }),
    );
    const created = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:poster");
    const { user } = renderWithUser(<MovieNightAsks />);
    await search(user);

    const row = (await screen.findByText("Elf (2003)")).closest("li");
    await waitFor(() =>
      expect(row?.querySelector("img")).toHaveAttribute("src", "blob:poster"),
    );
    const without = screen.getByText("Elf Again (2004)").closest("li");
    expect(without?.querySelector("img")).toBeNull();
    expect(without?.querySelector("svg")).not.toBeNull();
    expect(asked).toEqual(["/elf.jpg"]);
    created.mockRestore();
  });

  it("a kid's ask waits for a parent", async () => {
    const { sent } = setUp({ askStatus: "WAITING" });
    const { user } = renderWithUser(<MovieNightAsks />);
    await search(user);
    await user.click(
      await screen.findByRole("button", { name: "Ask for Elf Again" }),
    );

    expect(
      await screen.findByText(
        "Asked for Elf Again. A parent approves it with their PIN.",
      ),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toMatchObject({
      tmdbId: 20,
      title: "Elf Again",
      year: 2004,
    });
    expect(sent[0].pass).toBeNull();
  });

  it("a parent's ask goes straight to Seerr, with their unlock", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
      expiresAt: Date.now() + 300_000,
    });
    const { sent } = setUp({ askStatus: "SENT" });
    const { user } = renderWithUser(<MovieNightAsks />);
    await search(user);
    await user.click(
      await screen.findByRole("button", { name: "Ask for Elf Again" }),
    );

    expect(
      await screen.findByText(
        "Sent Elf Again to Seerr. It shows on Plex once it has downloaded.",
      ),
    ).toBeInTheDocument();
    expect(sent[0].pass).toBe("pp_mom");
  });

  it("says so when Seerr does not answer", async () => {
    setUp({ searchFails: true });
    const { user } = renderWithUser(<MovieNightAsks />);
    await search(user);

    expect(
      await screen.findByText("Seerr didn't answer. Try again in a minute."),
    ).toBeInTheDocument();
  });

  it("deciding the waiting asks needs a parent's PIN", async () => {
    setUp({ asks: [waitingAsk()] });
    const { user } = renderWithUser(<MovieNightAsks />);

    expect(
      await screen.findByText("Elf Again (2004), asked by Maya"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve Elf Again" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Decide (1)" }));

    expect(
      await screen.findByText("Who is deciding the movie asks?"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve Elf Again" }),
    ).not.toBeInTheDocument();
  });

  it("an unlocked parent approves or declines, and the pass goes along", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
      expiresAt: Date.now() + 300_000,
    });
    const { sent } = setUp({
      asks: [
        waitingAsk(),
        waitingAsk({ id: "a2", tmdbId: 21, title: "Elf Four", year: null }),
      ],
    });
    const { user } = renderWithUser(<MovieNightAsks />);
    await user.click(await screen.findByRole("button", { name: "Decide (2)" }));
    await user.click(
      await screen.findByRole("button", { name: "Approve Elf Again" }),
    );
    await user.click(screen.getByRole("button", { name: "Decline Elf Four" }));

    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map((s) => s.path)).toEqual([
      "/asks/a1/approve",
      "/asks/a2/decline",
    ]);
    expect(sent.every((s) => s.pass === "pp_mom")).toBe(true);
  });

  it("lists the week's sent and declined asks", async () => {
    setUp({
      asks: [
        waitingAsk({ id: "s1", status: "SENT", title: "Moana 2", year: 2024 }),
        waitingAsk({ id: "d1", status: "DECLINED", title: "Scary Movie" }),
      ],
    });
    renderWithUser(<MovieNightAsks />);

    expect(
      await screen.findByText("Moana 2 (2024): sent to Seerr"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Scary Movie (2004): declined"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Decide/ }),
    ).not.toBeInTheDocument();
  });
});

describe("MovieNightPicker with asking", () => {
  function setUpPicker(asksEnabled: boolean) {
    const movies: MovieNightMovie[] = [];
    server.use(
      http.get(`${API_BASE}/movie-night/config`, () =>
        HttpResponse.json({
          data: { enabled: true, asksEnabled },
          message: "",
        }),
      ),
      http.get(`${API_BASE}/movie-night/movies`, () =>
        HttpResponse.json({ data: movies, message: "" }),
      ),
      http.get(`${API_BASE}/movie-night/asks`, () =>
        HttpResponse.json({ data: [], message: "" }),
      ),
    );
  }

  it("offers asking for a new movie once Seerr is set up", async () => {
    setUpPicker(true);
    const { user } = renderWithUser(<MovieNightPicker onDone={() => {}} />);
    await user.click(
      await screen.findByRole("button", { name: "Ask for a new movie" }),
    );
    expect(
      await screen.findByLabelText("Movie to look for"),
    ).toBeInTheDocument();
  });

  it("does not offer it before", async () => {
    setUpPicker(false);
    renderWithUser(<MovieNightPicker onDone={() => {}} />);
    expect(
      await screen.findByText("Tap two to four movies, then start the vote."),
    ).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      screen.queryByRole("button", { name: "Ask for a new movie" }),
    ).not.toBeInTheDocument();
  });
});
