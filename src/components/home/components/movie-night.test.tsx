import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import type { MovieNightMovie } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, waitFor } from "@/test/test-utils";
import { MovieNightCard } from "./movie-night-card";
import { MovieNightPicker } from "./movie-night-picker";

setupMswServer();

function movie(extra: Partial<MovieNightMovie>): MovieNightMovie {
  return {
    ratingKey: "1",
    title: "Elf",
    year: 2003,
    minutes: 97,
    contentRating: "PG",
    summary: null,
    watched: false,
    holiday: true,
    hasPoster: false,
    ...extra,
  };
}

const MOVIES = [
  movie({ ratingKey: "1", title: "Elf" }),
  movie({
    ratingKey: "2",
    title: "Moana",
    year: 2016,
    minutes: 107,
    holiday: false,
  }),
  movie({
    ratingKey: "3",
    title: "Paddington 2",
    year: 2017,
    minutes: 104,
    holiday: false,
  }),
];

function setUp(enabled = true) {
  const queries: URLSearchParams[] = [];
  const polls: unknown[] = [];
  server.use(
    http.get(`${API_BASE}/movie-night/config`, () =>
      HttpResponse.json({ data: { enabled }, message: "" }),
    ),
    http.get(`${API_BASE}/movie-night/movies`, ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return HttpResponse.json({ data: MOVIES, message: "" });
    }),
    http.post(`${API_BASE}/polls`, async ({ request }) => {
      polls.push(await request.json());
      return HttpResponse.json({
        data: { id: "p1", question: "", options: [], votes: [] },
        message: "",
      });
    }),
  );
  return { queries, polls };
}

describe("MovieNightCard", () => {
  it("stays hidden until Movie Night is set up", async () => {
    setUp(false);
    const { container } = renderWithUser(<MovieNightCard />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });

  it("offers to pick a movie once it is set up", async () => {
    setUp(true);
    renderWithUser(<MovieNightCard />);
    expect(
      await screen.findByRole("button", { name: /pick a movie/i }),
    ).toBeInTheDocument();
  });
});

describe("MovieNightPicker", () => {
  it("lists the movies with year and length", async () => {
    setUp();
    renderWithUser(<MovieNightPicker onDone={() => {}} />);
    expect(
      await screen.findByRole("button", { name: /Elf, 2003, 1 h 37 min/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Moana/ })).toBeInTheDocument();
  });

  it("sends the filters the family taps", async () => {
    const { queries } = setUp();
    const { user } = renderWithUser(<MovieNightPicker onDone={() => {}} />);
    await screen.findByRole("button", { name: /Elf/ });

    await user.click(screen.getByRole("button", { name: "Unwatched" }));
    await user.click(screen.getByRole("button", { name: "Holiday" }));
    await user.click(screen.getByRole("button", { name: "Under 1 h 45" }));

    await waitFor(() => {
      const last = queries.at(-1);
      expect(last?.get("unwatched")).toBe("true");
      expect(last?.get("holiday")).toBe("true");
      expect(last?.get("maxMinutes")).toBe("105");
    });
  });

  it("starts a vote with the chosen movies", async () => {
    const { polls } = setUp();
    let done = false;
    const { user } = renderWithUser(
      <MovieNightPicker
        onDone={() => {
          done = true;
        }}
      />,
    );
    await user.click(await screen.findByRole("button", { name: /Elf/ }));
    await user.click(screen.getByRole("button", { name: /Moana/ }));
    expect(screen.getByRole("button", { name: /Elf/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(
      screen.getByRole("button", { name: "Start the vote (2)" }),
    );

    await waitFor(() => expect(done).toBe(true));
    expect(polls).toEqual([
      { question: "Movie night: which one?", options: ["Elf", "Moana"] },
    ]);
  });

  it("needs two movies for a vote and allows at most four", async () => {
    setUp();
    server.use(
      http.get(`${API_BASE}/movie-night/movies`, () =>
        HttpResponse.json({
          data: ["A", "B", "C", "D", "E"].map((t, i) =>
            movie({ ratingKey: String(i), title: t }),
          ),
          message: "",
        }),
      ),
    );
    const { user } = renderWithUser(<MovieNightPicker onDone={() => {}} />);
    await user.click(await screen.findByRole("button", { name: /^A,/ }));
    expect(
      screen.getByRole("button", { name: "Start the vote (1)" }),
    ).toBeDisabled();
    for (const t of ["B", "C", "D"]) {
      await user.click(
        screen.getByRole("button", { name: new RegExp(`^${t},`) }),
      );
    }
    expect(screen.getByRole("button", { name: /^E,/ })).toBeDisabled();
  });
});

describe("MovieNightPicker search", () => {
  const LIBRARY = [
    movie({ ratingKey: "1", title: "Elf" }),
    movie({ ratingKey: "2", title: "Moana", year: 2016 }),
    movie({ ratingKey: "3", title: "Paddington 2", year: 2017 }),
    movie({ ratingKey: "4", title: "Amélie", year: 2001 }),
    movie({
      ratingKey: "5",
      title: "Star Wars: The Empire Strikes Back",
      year: 1980,
    }),
  ];

  function setUpLibrary() {
    const result = setUp();
    server.use(
      http.get(`${API_BASE}/movie-night/movies`, () =>
        HttpResponse.json({ data: LIBRARY, message: "" }),
      ),
    );
    return result;
  }

  async function openPicker() {
    const { polls } = setUpLibrary();
    const rendered = renderWithUser(<MovieNightPicker onDone={() => {}} />);
    await screen.findByRole("button", { name: /Elf/ });
    return {
      ...rendered,
      polls,
      search: screen.getByRole("textbox", { name: "Search movies" }),
    };
  }

  it("narrows the movies as you type", async () => {
    const { user, search } = await openPicker();

    await user.type(search, "pad");

    expect(
      screen.getByRole("button", { name: /Paddington 2/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Elf/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Moana/ })).toBeNull();
  });

  it("ignores case and accents, and takes words in any order", async () => {
    const { user, search } = await openPicker();

    await user.type(search, "AMELIE");
    expect(screen.getByRole("button", { name: /Amélie/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Elf/ })).toBeNull();

    await user.clear(search);
    await user.type(search, "empire star");
    expect(
      screen.getByRole("button", { name: /Empire Strikes Back/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Amélie/ })).toBeNull();

    // Every word has to match: two titles' words together find neither.
    await user.clear(search);
    await user.type(search, "elf moana");
    expect(screen.queryByRole("button", { name: /Elf/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Moana/ })).toBeNull();
  });

  it("keeps movies chosen while a search hides them", async () => {
    const { user, search, polls } = await openPicker();

    await user.click(screen.getByRole("button", { name: /Elf/ }));
    await user.type(search, "moana");
    await user.click(screen.getByRole("button", { name: /Moana/ }));
    expect(
      screen.getByRole("button", { name: /Start the vote \(2\)/ }),
    ).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(search).toHaveValue("");
    expect(screen.getByRole("button", { name: /Elf/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(polls).toEqual([]);
  });

  it("says when no movie matches, and Clear brings them all back", async () => {
    const { user, search } = await openPicker();

    await user.type(search, "zzz");
    expect(screen.getByText(/No movies match “zzz”/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByRole("button", { name: /Elf/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Moana/ })).toBeInTheDocument();
  });
});
