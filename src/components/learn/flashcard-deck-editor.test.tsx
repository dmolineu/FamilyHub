import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember, Flashcard } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { FlashcardsManage } from "./flashcards-manage";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: false },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

const SPELLING = {
  id: "spelling",
  title: "Spelling",
  subject: "English",
  memberId: "maya",
  pointsPerSession: 5,
  starterKey: null,
  cardCount: 2,
  dueCount: 0,
  newCount: 0,
  reviewedToday: 0,
  awardedToday: false,
};

const CARDS: Flashcard[] = [
  { id: "c1", front: "because", back: "b-e-c-a-u-s-e" },
  { id: "c2", front: "friend", back: "f-r-i-e-n-d" },
];

function useCards(cards: Flashcard[]) {
  server.use(
    http.get(`${API_BASE}/learn/flashcards/decks/spelling/cards`, () =>
      HttpResponse.json({ data: cards, message: "" }),
    ),
  );
}

/** Renders the manage screen and opens the Spelling deck's editor. */
async function openEditor() {
  const rendered = renderWithUser(<FlashcardsManage />);
  await rendered.user.click(
    await screen.findByRole("button", { name: /edit spelling/i }),
  );
  const editor = await screen.findByRole("region", {
    name: /edit spelling/i,
  });
  return { ...rendered, editor };
}

describe("Flashcard deck editor", () => {
  beforeEach(() => {
    seedFamilyStore({ name: "Test Family", members: MEMBERS });
    server.use(
      http.get(`${API_BASE}/learn/flashcards/starters`, () =>
        HttpResponse.json({ data: [], message: "" }),
      ),
      http.get(`${API_BASE}/learn/flashcards/decks`, () =>
        HttpResponse.json({ data: [SPELLING], message: "" }),
      ),
    );
    useCards(CARDS);
  });

  it("opens from the deck row and lists the deck's cards", async () => {
    const { editor } = await openEditor();
    expect(await within(editor).findByText("because")).toBeInTheDocument();
    expect(within(editor).getByText("f-r-i-e-n-d")).toBeInTheDocument();
  });

  it("saves the deck's name, owner and points, keeping its subject", async () => {
    let body: unknown = null;
    server.use(
      http.put(
        `${API_BASE}/learn/flashcards/decks/spelling`,
        async ({ request }) => {
          body = await request.json();
          return HttpResponse.json({ data: SPELLING, message: "Saved" });
        },
      ),
    );
    const { user, editor } = await openEditor();
    const name = within(editor).getByLabelText(/deck name/i);
    await user.clear(name);
    await user.type(name, "Week 4 words");
    await user.selectOptions(within(editor).getByLabelText(/^for$/i), "");
    const points = within(editor).getByLabelText(/points/i);
    await user.clear(points);
    await user.type(points, "10");
    await user.click(
      within(editor).getByRole("button", { name: /save deck/i }),
    );
    await waitFor(() =>
      expect(body).toEqual({
        title: "Week 4 words",
        subject: "English",
        memberId: null,
        pointsPerSession: 10,
      }),
    );
  });

  it("changes one card", async () => {
    let body: unknown = null;
    server.use(
      http.put(`${API_BASE}/learn/flashcards/cards/c2`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          data: { id: "c2", front: "friends", back: "f-r-i-e-n-d-s" },
          message: "Card saved",
        });
      }),
    );
    const { user, editor } = await openEditor();
    await user.click(
      await within(editor).findByRole("button", { name: /edit card friend/i }),
    );
    const front = within(editor).getByLabelText(/^front$/i);
    const back = within(editor).getByLabelText(/^back$/i);
    await user.clear(front);
    await user.type(front, "friends");
    await user.clear(back);
    await user.type(back, "f-r-i-e-n-d-s");
    await user.click(
      within(editor).getByRole("button", { name: /save card/i }),
    );
    await waitFor(() =>
      expect(body).toEqual({ front: "friends", back: "f-r-i-e-n-d-s" }),
    );
  });

  it("won't save a card with an empty side", async () => {
    let called = false;
    server.use(
      http.put(`${API_BASE}/learn/flashcards/cards/c1`, () => {
        called = true;
        return HttpResponse.json({ data: CARDS[0], message: "" });
      }),
    );
    const { user, editor } = await openEditor();
    await user.click(
      await within(editor).findByRole("button", { name: /edit card because/i }),
    );
    await user.clear(within(editor).getByLabelText(/^back$/i));
    expect(
      within(editor).getByRole("button", { name: /save card/i }),
    ).toBeDisabled();
    expect(called).toBe(false);
  });

  it("removes a card after a second tap", async () => {
    let removed = false;
    server.use(
      http.delete(`${API_BASE}/learn/flashcards/cards/c1`, () => {
        removed = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user, editor } = await openEditor();
    await user.click(
      await within(editor).findByRole("button", {
        name: /remove card because/i,
      }),
    );
    expect(removed).toBe(false);
    await user.click(
      within(editor).getByRole("button", {
        name: /tap again to remove card because/i,
      }),
    );
    await waitFor(() => expect(removed).toBe(true));
  });

  it("adds new cards typed one per line, in order", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(
        `${API_BASE}/learn/flashcards/decks/spelling/cards`,
        async ({ request }) => {
          const card = (await request.json()) as Flashcard;
          bodies.push(card);
          return HttpResponse.json(
            { data: { ...card, id: `n${bodies.length}` }, message: "" },
            { status: 201 },
          );
        },
      ),
    );
    const { user, editor } = await openEditor();
    await user.type(
      within(editor).getByLabelText(/new cards/i),
      "school | s-c-h-o-o-l{enter}{enter}people | p-e-o-p-l-e",
    );
    await user.click(
      within(editor).getByRole("button", { name: /add cards/i }),
    );
    await waitFor(() =>
      expect(bodies).toEqual([
        { front: "school", back: "s-c-h-o-o-l" },
        { front: "people", back: "p-e-o-p-l-e" },
      ]),
    );
    await waitFor(() =>
      expect(within(editor).getByLabelText(/new cards/i)).toHaveValue(""),
    );
  });

  it("says which new line isn't a card and adds nothing", async () => {
    let called = false;
    server.use(
      http.post(`${API_BASE}/learn/flashcards/decks/spelling/cards`, () => {
        called = true;
        return HttpResponse.json({ data: CARDS[0], message: "" });
      }),
    );
    const { user, editor } = await openEditor();
    await user.type(
      within(editor).getByLabelText(/new cards/i),
      "ok | fine{enter}no bar",
    );
    await user.click(
      within(editor).getByRole("button", { name: /add cards/i }),
    );
    expect(await within(editor).findByRole("alert")).toHaveTextContent(
      /line 2/i,
    );
    expect(called).toBe(false);
  });

  it("finds cards in a big deck", async () => {
    useCards(
      Array.from({ length: 30 }, (_, i) => ({
        id: `t${i}`,
        front: `${i + 1} × 7`,
        back: String((i + 1) * 7),
      })),
    );
    const { user, editor } = await openEditor();
    await within(editor).findByText("1 × 7");
    await user.type(within(editor).getByLabelText(/find a card/i), "12 ×");
    expect(within(editor).getByText("12 × 7")).toBeInTheDocument();
    expect(within(editor).queryByText("1 × 7")).not.toBeInTheDocument();
  });
});
