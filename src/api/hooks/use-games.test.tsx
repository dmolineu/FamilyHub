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
  useGameSettings,
  useStartGameSession,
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
      http.post(`${API_BASE}/games/sessions/:id/end`, ({ params }) => {
        ended = String(params.id);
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
    end.result.current.mutate("s1");
    await waitFor(() => expect(end.result.current.isSuccess).toBe(true));
    expect(ended).toBe("s1");
  });
});
