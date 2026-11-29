import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember, WallMessage } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { WallMessageSheet } from "./wall-message-sheet";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral" },
  { id: "maya", name: "Maya", color: "teal" },
];

describe("WallMessageSheet", () => {
  let messages: WallMessage[];
  let sent: Array<Record<string, unknown>>;

  beforeEach(() => {
    messages = [];
    sent = [];
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    server.use(
      http.get(`${API_BASE}/wall-messages`, () =>
        HttpResponse.json({ data: messages, message: "" }),
      ),
      http.post(`${API_BASE}/wall-messages`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        sent.push(body);
        const message: WallMessage = {
          id: `m${sent.length}`,
          text: String(body.text),
          fromMemberId: (body.fromMemberId as string) ?? null,
          fromName: body.fromMemberId === "mom" ? "Mom" : null,
          createdAt: "2026-11-29T23:00:00Z",
        };
        messages = [message, ...messages];
        return HttpResponse.json(
          { data: message, message: "Message sent" },
          { status: 201 },
        );
      }),
      http.post(`${API_BASE}/wall-messages/:id/dismiss`, ({ params }) => {
        messages = messages.filter((m) => m.id !== params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
  });

  it("sends a message from someone, and lists it as up on the wall", async () => {
    const { user } = renderWithUser(
      <WallMessageSheet isOpen onClose={() => {}} />,
    );

    await user.type(screen.getByLabelText("Message"), "Dinner in 10 minutes!");
    const from = screen.getByRole("group", { name: "From" });
    await user.click(within(from).getByRole("button", { name: "Mom" }));
    await user.click(screen.getByRole("button", { name: "Send to the wall" }));

    await waitFor(() =>
      expect(sent).toEqual([
        { text: "Dinner in 10 minutes!", fromMemberId: "mom" },
      ]),
    );
    const up = await screen.findByRole("list", { name: "On the wall now" });
    expect(up).toHaveTextContent("Dinner in 10 minutes!");
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("takes a message down", async () => {
    messages = [
      {
        id: "m9",
        text: "Shoes on",
        fromMemberId: null,
        fromName: null,
        createdAt: "2026-11-29T23:00:00Z",
      },
    ];
    const { user } = renderWithUser(
      <WallMessageSheet isOpen onClose={() => {}} />,
    );

    await user.click(
      await screen.findByRole("button", { name: "Take down Shoes on" }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Shoes on")).not.toBeInTheDocument(),
    );
  });

  it("sends nothing blank", async () => {
    renderWithUser(<WallMessageSheet isOpen onClose={() => {}} />);
    expect(
      screen.getByRole("button", { name: "Send to the wall" }),
    ).toBeDisabled();
  });
});
