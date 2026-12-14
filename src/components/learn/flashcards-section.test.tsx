import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember, FlashcardDeck } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { FlashcardsSection } from "./flashcards-section";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: false },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

function deck(extra: Partial<FlashcardDeck> = {}): FlashcardDeck {
  return {
    id: "capitals",
    title: "US states & capitals",
    subject: "Geography",
    memberId: null,
    pointsPerSession: 5,
    starterKey: "us-capitals",
    cardCount: 50,
    dueCount: 1,
    newCount: 1,
    reviewedToday: 0,
    awardedToday: false,
    ...extra,
  };
}

const CARDS = [
  { id: "ne", front: "Nebraska", back: "Lincoln" },
  { id: "ca", front: "California", back: "Sacramento" },
];

describe("FlashcardsSection", () => {
  beforeEach(() => {
    seedFamilyStore({ name: "Test Family", members: MEMBERS });
  });

  it("asks who is practising when nobody is picked, then shows their decks", async () => {
    let asked: string | null = null;
    server.use(
      http.get(`${API_BASE}/learn/flashcards/decks`, ({ request }) => {
        asked = new URL(request.url).searchParams.get("memberId");
        return HttpResponse.json({ data: [deck()], message: "" });
      }),
    );
    const { user } = renderWithUser(<FlashcardsSection personId={null} />);
    await user.click(await screen.findByRole("button", { name: /maya/i }));
    expect(
      await screen.findByRole("button", { name: /us states & capitals/i }),
    ).toHaveTextContent(/2 to practise/i);
    expect(asked).toBe("maya");
  });

  it("says when there are no decks yet", async () => {
    server.use(
      http.get(`${API_BASE}/learn/flashcards/decks`, () =>
        HttpResponse.json({ data: [], message: "" }),
      ),
    );
    renderWithUser(<FlashcardsSection personId="maya" />);
    expect(
      await screen.findByText(/no flashcard decks yet/i),
    ).toBeInTheDocument();
  });

  it("shows a deck finished today as done", async () => {
    server.use(
      http.get(`${API_BASE}/learn/flashcards/decks`, () =>
        HttpResponse.json({
          data: [deck({ dueCount: 0, newCount: 0, awardedToday: true })],
          message: "",
        }),
      ),
    );
    renderWithUser(<FlashcardsSection personId="maya" />);
    expect(
      await screen.findByRole("button", { name: /us states & capitals/i }),
    ).toHaveTextContent(/done today/i);
  });

  it("practises: question, answer, rating, and the points at the end", async () => {
    const reviews: unknown[] = [];
    server.use(
      http.get(`${API_BASE}/learn/flashcards/decks`, () =>
        HttpResponse.json({ data: [deck()], message: "" }),
      ),
      http.get(`${API_BASE}/learn/flashcards/decks/capitals/queue`, () =>
        HttpResponse.json({ data: CARDS, message: "" }),
      ),
      http.post(
        `${API_BASE}/learn/flashcards/cards/:id/review`,
        async ({ params, request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          reviews.push({ card: params.id, ...body });
          const last = params.id === "ca";
          return HttpResponse.json({
            data: {
              dueAt: "2026-12-20T00:00:00Z",
              queueLeft: last ? 0 : 1,
              reviewedToday: reviews.length,
              pointsAwarded: last ? 5 : 0,
            },
            message: "",
          });
        },
      ),
    );
    const { user } = renderWithUser(<FlashcardsSection personId="maya" />);
    await user.click(
      await screen.findByRole("button", { name: /us states & capitals/i }),
    );
    expect(await screen.findByText("Nebraska")).toBeInTheDocument();
    expect(screen.queryByText("Lincoln")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /show answer/i }));
    expect(screen.getByText("Lincoln")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^good$/i }));

    expect(await screen.findByText("California")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /show answer/i }));
    await user.click(screen.getByRole("button", { name: /^easy$/i }));

    expect(await screen.findByText(/all done/i)).toHaveTextContent(
      /\+5 points/i,
    );
    await waitFor(() => expect(reviews).toHaveLength(2));
    expect(reviews[0]).toMatchObject({
      card: "ne",
      memberId: "maya",
      rating: "GOOD",
    });
    expect(reviews[1]).toMatchObject({ card: "ca", rating: "EASY" });
    expect(typeof (reviews[0] as { elapsedMs: unknown }).elapsedMs).toBe(
      "number",
    );
  });
});
