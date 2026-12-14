import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { FlashcardsManage } from "./flashcards-manage";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: false },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

const STARTERS = [
  {
    key: "multiplication",
    title: "Times tables 1–12",
    subject: "Math",
    cardCount: 144,
  },
  {
    key: "us-capitals",
    title: "US states & capitals",
    subject: "Geography",
    cardCount: 50,
  },
];

const SPELLING = {
  id: "spelling",
  title: "Spelling",
  subject: null,
  memberId: "maya",
  pointsPerSession: 5,
  starterKey: null,
  cardCount: 2,
  dueCount: 0,
  newCount: 0,
  reviewedToday: 0,
  awardedToday: false,
};

describe("FlashcardsManage", () => {
  beforeEach(() => {
    seedFamilyStore({ name: "Test Family", members: MEMBERS });
    server.use(
      http.get(`${API_BASE}/learn/flashcards/starters`, () =>
        HttpResponse.json({ data: STARTERS, message: "" }),
      ),
      http.get(`${API_BASE}/learn/flashcards/decks`, () =>
        HttpResponse.json({ data: [SPELLING], message: "" }),
      ),
    );
  });

  it("lists the decks with who they are for", async () => {
    renderWithUser(<FlashcardsManage />);
    expect(await screen.findByText("Spelling")).toBeInTheDocument();
    expect(screen.getByText(/maya · 2 cards/i)).toBeInTheDocument();
  });

  it("adds a starter deck for everyone", async () => {
    let body: unknown = null;
    server.use(
      http.post(
        `${API_BASE}/learn/flashcards/decks/starter`,
        async ({ request }) => {
          body = await request.json();
          return HttpResponse.json(
            { data: { ...SPELLING, id: "cap" }, message: "" },
            { status: 201 },
          );
        },
      ),
    );
    const { user } = renderWithUser(<FlashcardsManage />);
    await screen.findByText("Spelling");
    await user.selectOptions(
      screen.getByLabelText(/starter deck/i),
      "us-capitals",
    );
    await user.click(screen.getByRole("button", { name: /add starter/i }));
    await waitFor(() =>
      expect(body).toEqual({ key: "us-capitals", memberId: null }),
    );
  });

  it("makes a deck from one card per line, front | back", async () => {
    let body: unknown = null;
    server.use(
      http.post(`${API_BASE}/learn/flashcards/decks`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { data: { ...SPELLING, id: "new" }, message: "" },
          { status: 201 },
        );
      }),
    );
    const { user } = renderWithUser(<FlashcardsManage />);
    await screen.findByText("Spelling");
    await user.type(screen.getByLabelText(/deck name/i), "Week 3 words");
    await user.selectOptions(screen.getByLabelText(/^for$/i), "maya");
    await user.type(
      screen.getByLabelText(/cards/i),
      "because | b-e-c-a-u-s-e{enter}friend | f-r-i-e-n-d{enter}{enter}",
    );
    await user.click(screen.getByRole("button", { name: /make deck/i }));
    await waitFor(() =>
      expect(body).toEqual({
        title: "Week 3 words",
        memberId: "maya",
        pointsPerSession: 5,
        cards: [
          { front: "because", back: "b-e-c-a-u-s-e" },
          { front: "friend", back: "f-r-i-e-n-d" },
        ],
      }),
    );
  });

  it("says which lines aren't cards", async () => {
    const { user } = renderWithUser(<FlashcardsManage />);
    await screen.findByText("Spelling");
    await user.type(screen.getByLabelText(/deck name/i), "Oops");
    await user.type(screen.getByLabelText(/cards/i), "no bar here");
    await user.click(screen.getByRole("button", { name: /make deck/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/line 1/i);
  });

  it("removes a deck", async () => {
    let removed = false;
    server.use(
      http.delete(`${API_BASE}/learn/flashcards/decks/spelling`, () => {
        removed = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderWithUser(<FlashcardsManage />);
    await user.click(
      await screen.findByRole("button", { name: /remove spelling/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /tap again to remove spelling/i }),
    );
    await waitFor(() => expect(removed).toBe(true));
  });
});
