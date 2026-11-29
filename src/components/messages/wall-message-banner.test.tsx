import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WallMessage } from "@/lib/types";
import { useDisplayStore } from "@/stores/display-store";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { SPOKEN_MESSAGES_KEY, WallMessageBanner } from "./wall-message-banner";

setupMswServer();

const DINNER: WallMessage = {
  id: "msg-1",
  text: "Dinner in 10 minutes!",
  fromMemberId: "mom",
  fromName: "Mom",
  createdAt: "2026-11-29T23:00:00Z",
};

const speak = vi.fn();

describe("WallMessageBanner", () => {
  let dismissed: string[];

  beforeEach(() => {
    localStorage.clear();
    dismissed = [];
    speak.mockClear();
    vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn() });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    seedFamilyStore({ members: [], timezone: "America/Los_Angeles" });
    server.use(
      http.get(`${API_BASE}/wall-messages`, () =>
        HttpResponse.json({
          data: dismissed.includes(DINNER.id) ? [] : [DINNER],
          message: "",
        }),
      ),
      http.post(`${API_BASE}/wall-messages/:id/dismiss`, ({ params }) => {
        dismissed.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    useDisplayStore.setState({ mode: "standard" });
  });

  it("shows nothing away from the wall", async () => {
    useDisplayStore.setState({ mode: "standard" });
    renderWithUser(<WallMessageBanner enabled />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("Dinner in 10 minutes!")).not.toBeInTheDocument();
    expect(speak).not.toHaveBeenCalled();
  });

  it("shows a message on the wall and reads it aloud once", async () => {
    useDisplayStore.setState({ mode: "wall" });
    const { rerender } = renderWithUser(<WallMessageBanner enabled />);

    expect(
      await screen.findByText("Dinner in 10 minutes!"),
    ).toBeInTheDocument();
    expect(screen.getByText(/From Mom/)).toBeInTheDocument();
    await waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
    expect(speak.mock.calls[0][0].text).toBe(
      "Message from Mom. Dinner in 10 minutes!",
    );

    rerender(<WallMessageBanner enabled />);
    await new Promise((r) => setTimeout(r, 50));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(localStorage.getItem(SPOKEN_MESSAGES_KEY) ?? "[]"),
    ).toEqual(["msg-1"]);
  });

  it("takes a message down when someone taps Got it", async () => {
    useDisplayStore.setState({ mode: "wall" });
    const { user } = renderWithUser(<WallMessageBanner enabled />);

    await user.click(await screen.findByRole("button", { name: "Got it" }));

    await waitFor(() => expect(dismissed).toEqual(["msg-1"]));
    await waitFor(() =>
      expect(
        screen.queryByText("Dinner in 10 minutes!"),
      ).not.toBeInTheDocument(),
    );
  });
});
