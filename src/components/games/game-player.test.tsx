import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import type { GameSession } from "@/lib/types";
import { useGameSoundStore } from "@/stores/game-sound-store";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, waitFor, within } from "@/test/test-utils";
import type { HubGame, HubGameProps } from "./catalog";
import { GamePlayer } from "./game-player";

setupMswServer();

const SESSION: GameSession = {
  id: "s1",
  memberId: "maya",
  memberName: "Maya",
  minutes: 10,
  points: 5,
  game: null,
  startedAt: new Date(Date.now() - 1000).toISOString(),
  endsAt: new Date(Date.now() + 10 * 60_000).toISOString(),
};

function Finisher({ onScore }: HubGameProps) {
  return (
    <button type="button" onClick={() => onScore?.(42)}>
      Finish round
    </button>
  );
}

function game(overrides: Partial<HubGame> = {}): HubGame {
  return {
    id: "fruit-chop",
    name: "Fruit Chop",
    blurb: "Swipe to chop",
    emoji: "🍉",
    component: Finisher,
    scored: true,
    hasSound: true,
    ...overrides,
  };
}

function renderPlayer(g: HubGame) {
  return renderWithUser(
    <GamePlayer
      session={SESSION}
      game={g}
      onChangeGame={() => undefined}
      onDone={() => undefined}
      onTimeUp={() => undefined}
      onExtended={() => undefined}
    />,
  );
}

describe("GamePlayer scores", () => {
  it("sends a finished round's score under the session and cheers a family record", async () => {
    let sent: { id: string; body: unknown } | null = null;
    server.use(
      http.post(
        `${API_BASE}/games/sessions/:id/scores`,
        async ({ params, request }) => {
          sent = { id: String(params.id), body: await request.json() };
          return HttpResponse.json({
            data: {
              game: "fruit-chop",
              score: 42,
              best: 42,
              newBest: true,
              familyRecord: true,
            },
            message: "",
          });
        },
      ),
    );
    const { user } = renderPlayer(game());
    await user.click(
      await screen.findByRole("button", { name: "Finish round" }),
    );

    await waitFor(() =>
      expect(sent).toEqual({
        id: "s1",
        body: { game: "fruit-chop", score: 42 },
      }),
    );
    const dialog = screen.getByRole("dialog");
    expect(
      await within(dialog).findByText("Family record! 42"),
    ).toBeInTheDocument();
  });

  it("says a new best that isn't the family's record", async () => {
    server.use(
      http.post(`${API_BASE}/games/sessions/:id/scores`, () =>
        HttpResponse.json({
          data: {
            game: "fruit-chop",
            score: 42,
            best: 42,
            newBest: true,
            familyRecord: false,
          },
          message: "",
        }),
      ),
    );
    const { user } = renderPlayer(game());
    await user.click(
      await screen.findByRole("button", { name: "Finish round" }),
    );
    expect(await screen.findByText("New best! 42")).toBeInTheDocument();
  });

  it("keeps playing, and says so, when the score can't be saved", async () => {
    server.use(
      http.post(`${API_BASE}/games/sessions/:id/scores`, () =>
        HttpResponse.json({ message: "nope" }, { status: 500 }),
      ),
    );
    const { user } = renderPlayer(game());
    await user.click(
      await screen.findByRole("button", { name: "Finish round" }),
    );
    expect(await screen.findByText("Score not saved")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Finish round" }),
    ).toBeInTheDocument();
  });

  it("sends nothing for a game that keeps no score", async () => {
    let calls = 0;
    server.use(
      http.post(`${API_BASE}/games/sessions/:id/scores`, () => {
        calls++;
        return HttpResponse.json({ message: "" }, { status: 400 });
      }),
    );
    const { user } = renderPlayer(game({ id: "four-in-a-row", scored: false }));
    await user.click(
      await screen.findByRole("button", { name: "Finish round" }),
    );
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
  });
});

describe("GamePlayer sound", () => {
  it("has a mute button for a game with sound, remembered on this device", async () => {
    const { user } = renderPlayer(game());
    const mute = await screen.findByRole("button", { name: "Mute sound" });
    await user.click(mute);
    expect(useGameSoundStore.getState().muted).toBe(true);
    expect(
      screen.getByRole("button", { name: "Turn sound on" }),
    ).toBeInTheDocument();
  });

  it("has no mute button for a silent game", async () => {
    renderPlayer(game({ hasSound: false }));
    await screen.findByRole("button", { name: "Finish round" });
    expect(
      screen.queryByRole("button", { name: "Mute sound" }),
    ).not.toBeInTheDocument();
  });

  it("never scrolls the game area, so every game fits the screen", async () => {
    renderPlayer(game());
    await screen.findByRole("button", { name: "Finish round" });
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("main")).toHaveClass("overflow-hidden");
  });
});

describe("GamePlayer and the page under it", () => {
  it("hides the app under the game while it plays, and shows it again after", async () => {
    // The wall drew Brick Breaker at 30 fps: the blurred header and Home's animations
    // under the full-screen game were still drawn every frame (2026-12-11).
    const { unmount } = renderPlayer(game());
    await screen.findByRole("button", { name: "Finish round" });
    expect(document.documentElement).toHaveClass("game-open");
    unmount();
    expect(document.documentElement).not.toHaveClass("game-open");
  });
});
