import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import type { GameSession, GameSettings } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  gameKeys,
  useActiveGameSessions,
  useEndGameSession,
  useExtendGameSession,
  useGameScores,
  useGameSettings,
  useStartGameSession,
  useSubmitGameScore,
  useUpdateGameSettings,
} from "./use-games";

const SETTINGS: GameSettings = {
  enabled: true,
  pointsPerBlock: 1,
  blockMinutes: 3,
  allowedHoursEnabled: false,
  allowedFrom: null,
  allowedUntil: null,
  dailyCapEnabled: false,
  dailyCapMinutes: null,
  choresFirst: false,
  pinToStart: false,
};

const SESSION: GameSession = {
  id: "s1",
  memberId: "maya",
  memberName: "Maya",
  minutes: 30,
  points: 10,
  game: "memory-match",
  startedAt: "2026-11-30T01:00:00Z",
  endsAt: "2026-11-30T01:30:00Z",
};

describe("game hooks", () => {
  setupMswServer();
  let queryClient: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
        mutations: { retry: false },
      },
    });
  });

  it("reads the settings and the sessions running now", async () => {
    server.use(
      http.get(`${API_BASE}/games/settings`, () =>
        HttpResponse.json({ data: SETTINGS, message: "" }),
      ),
      http.get(`${API_BASE}/games/sessions/active`, () =>
        HttpResponse.json({ data: [SESSION], message: "" }),
      ),
    );
    const settings = renderHook(() => useGameSettings(), { wrapper });
    const active = renderHook(() => useActiveGameSessions(), { wrapper });
    await waitFor(() => expect(settings.result.current.data).toEqual(SETTINGS));
    await waitFor(() => expect(active.result.current.data).toEqual([SESSION]));
  });

  it("buys play time and refreshes sessions and balances", async () => {
    let body: unknown;
    server.use(
      http.post(`${API_BASE}/games/sessions`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { data: SESSION, message: "" },
          { status: 201 },
        );
      }),
    );
    queryClient.setQueryData(gameKeys.active(), { data: [], message: "" });
    const { result } = renderHook(() => useStartGameSession(), { wrapper });
    result.current.mutate({
      memberId: "maya",
      minutes: 30,
      game: "memory-match",
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(body).toEqual({
      memberId: "maya",
      minutes: 30,
      game: "memory-match",
    });
    expect(queryClient.getQueryState(gameKeys.active())?.isInvalidated).toBe(
      true,
    );
  });

  it("saves settings with a parent's PIN and ends a session", async () => {
    let saved: unknown;
    let ended = "";
    server.use(
      http.put(`${API_BASE}/games/settings`, async ({ request }) => {
        saved = await request.json();
        return HttpResponse.json({
          data: { ...SETTINGS, choresFirst: true },
          message: "",
        });
      }),
      http.post(`${API_BASE}/games/sessions/:id/end`, ({ params, request }) => {
        ended = `${params.id} as ${new URL(request.url).searchParams.get("memberId")}`;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const update = renderHook(() => useUpdateGameSettings(), { wrapper });
    update.result.current.mutate({
      approverMemberId: "mom",
      pin: "2468",
      choresFirst: true,
    });
    await waitFor(() => expect(update.result.current.isSuccess).toBe(true));
    expect(saved).toEqual({
      approverMemberId: "mom",
      pin: "2468",
      choresFirst: true,
    });
    expect(
      queryClient.getQueryData<{ data: GameSettings }>(gameKeys.settings())
        ?.data.choresFirst,
    ).toBe(true);

    const end = renderHook(() => useEndGameSession(), { wrapper });
    end.result.current.mutate({ id: "s1", memberId: "maya" });
    await waitFor(() => expect(end.result.current.isSuccess).toBe(true));
    // The API ends a session only for its own player (or a parent's pass).
    expect(ended).toBe("s1 as maya");
  });

  it("adds time to a session and refreshes the running list", async () => {
    let sent: { id: string; body: unknown } | null = null;
    server.use(
      http.post(
        `${API_BASE}/games/sessions/:id/extend`,
        async ({ params, request }) => {
          sent = { id: String(params.id), body: await request.json() };
          return HttpResponse.json({ data: { id: "s1" }, message: "" });
        },
      ),
    );
    queryClient.setQueryData(gameKeys.active(), { data: [] });
    const extend = renderHook(() => useExtendGameSession(), { wrapper });
    extend.result.current.mutate({
      id: "s1",
      request: { minutes: 15, approverMemberId: "mom", pin: "pp_mom" },
    });
    await waitFor(() => expect(extend.result.current.isSuccess).toBe(true));
    expect(sent).toEqual({
      id: "s1",
      body: { minutes: 15, approverMemberId: "mom", pin: "pp_mom" },
    });
    expect(queryClient.getQueryState(gameKeys.active())?.isInvalidated).toBe(
      true,
    );
  });

  it("reads the family's best scores and sends a round's score, refreshing the board", async () => {
    let board = [
      {
        memberId: "maya",
        memberName: "Maya",
        game: "fruit-chop",
        score: 40,
        achievedAt: "2026-12-01T01:00:00Z",
      },
    ];
    let sent: { id: string; body: unknown } | null = null;
    server.use(
      http.get(`${API_BASE}/games/scores`, () =>
        HttpResponse.json({ data: board, message: "" }),
      ),
      http.post(
        `${API_BASE}/games/sessions/:id/scores`,
        async ({ params, request }) => {
          sent = { id: String(params.id), body: await request.json() };
          board = [{ ...board[0], score: 55 }];
          return HttpResponse.json({
            data: {
              game: "fruit-chop",
              score: 55,
              best: 55,
              newBest: true,
              familyRecord: true,
            },
            message: "",
          });
        },
      ),
    );
    const scores = renderHook(() => useGameScores(), { wrapper });
    await waitFor(() => expect(scores.result.current.data?.[0].score).toBe(40));

    const submit = renderHook(() => useSubmitGameScore(), { wrapper });
    submit.result.current.mutate({
      sessionId: "s1",
      game: "fruit-chop",
      score: 55,
    });
    await waitFor(() => expect(submit.result.current.isSuccess).toBe(true));
    expect(sent).toEqual({ id: "s1", body: { game: "fruit-chop", score: 55 } });
    expect(submit.result.current.data?.familyRecord).toBe(true);
    await waitFor(() => expect(scores.result.current.data?.[0].score).toBe(55));
    expect(queryClient.getQueryState(gameKeys.scores())).toBeDefined();
  });
});
