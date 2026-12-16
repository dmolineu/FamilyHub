import { delay, HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_TOKEN_STORAGE_KEY } from "@/lib/constants";
import { server, setupMswServer } from "@/test/mocks/server";
import {
  AGENT_URL,
  agentStatus,
  consoleArtUrl,
  GAMES_LIST_MS,
  listConsoleGames,
  playConsoleGame,
  stopConsoleGame,
} from "./games-agent";

setupMswServer();

describe("games helper client", () => {
  beforeEach(() => localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, "wall-token"));

  it("asks the helper for a game's box art, each part of the name encoded", () => {
    expect(consoleArtUrl("nes/Chip 'n Dale & Co (USA).nes")).toBe(
      `${AGENT_URL}/art/nes/Chip%20'n%20Dale%20%26%20Co%20(USA).nes`,
    );
  });

  it("lists the console games the wall has", async () => {
    server.use(
      http.get(`${AGENT_URL}/games`, () =>
        HttpResponse.json({
          systems: [
            {
              id: "snes",
              name: "Super Nintendo",
              games: [{ id: "snes/A.sfc", title: "A" }],
            },
          ],
        }),
      ),
    );
    expect(await listConsoleGames()).toEqual([
      {
        id: "snes",
        name: "Super Nintendo",
        games: [{ id: "snes/A.sfc", title: "A" }],
      },
    ]);
  });

  it("has no console games where no helper answers", async () => {
    server.use(http.get(`${AGENT_URL}/games`, () => HttpResponse.error()));
    expect(await listConsoleGames()).toEqual([]);
  });

  it("waits for a games folder that takes seconds to reconnect", async () => {
    server.use(
      http.get(`${AGENT_URL}/games`, async () => {
        await delay(2500);
        return HttpResponse.json({ systems: [] });
      }),
    );
    const timeout = vi.spyOn(AbortSignal, "timeout");
    expect(await listConsoleGames()).toEqual([]);
    expect(timeout).toHaveBeenCalledWith(GAMES_LIST_MS);
    timeout.mockRestore();
  });

  it("says so when the helper is there but can't list its games", async () => {
    server.use(
      http.get(`${AGENT_URL}/games`, () =>
        HttpResponse.json({ message: "No folder." }, { status: 500 }),
      ),
    );
    await expect(listConsoleGames()).rejects.toThrow();
  });

  it("says so when the list takes too long, rather than showing no games", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(
        AbortSignal.abort(new DOMException("too slow", "TimeoutError")),
      );
    await expect(listConsoleGames()).rejects.toThrow("too slow");
    timeout.mockRestore();
  });

  it("starts a game with the session and the wall's own sign-in, and says why it won't", async () => {
    let auth: string | null = null;
    let body: unknown;
    server.use(
      http.post(`${AGENT_URL}/play`, async ({ request }) => {
        auth = request.headers.get("Authorization");
        body = await request.json();
        return HttpResponse.json({
          title: "A",
          endsAt: "2026-11-30T02:30:00Z",
        });
      }),
    );
    expect(await playConsoleGame("s1", "snes/A.sfc")).toEqual({
      title: "A",
      endsAt: "2026-11-30T02:30:00Z",
    });
    expect(auth).toBe("Bearer wall-token");
    expect(body).toEqual({ sessionId: "s1", game: "snes/A.sfc" });

    server.use(
      http.post(`${AGENT_URL}/play`, () =>
        HttpResponse.json(
          { message: "That game time isn't running." },
          { status: 403 },
        ),
      ),
    );
    await expect(playConsoleGame("s1", "snes/A.sfc")).rejects.toThrow(
      "That game time isn't running.",
    );
  });

  it("stops the game and reads what is playing", async () => {
    let stopped = false;
    server.use(
      http.post(`${AGENT_URL}/stop`, () => {
        stopped = true;
        return new HttpResponse(null, { status: 204 });
      }),
      http.get(`${AGENT_URL}/status`, () =>
        HttpResponse.json({ playing: false }),
      ),
    );
    await stopConsoleGame();
    expect(stopped).toBe(true);
    expect(await agentStatus()).toEqual({ playing: false });
  });
});
