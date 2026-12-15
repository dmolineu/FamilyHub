import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { useAlerts } from "./use-alerts";
import { usePendingApprovalCount } from "./use-chores";
import { useDecideMovieAsk, useMovieAsks } from "./use-movie-night";

setupMswServer();

describe("deciding a movie ask", () => {
  it("also refreshes the number to approve and the bell", async () => {
    let waiting = 1;
    server.use(
      http.get(`${API_BASE}/chores/approvals/count`, () =>
        HttpResponse.json({ data: { count: 0, movieAsks: waiting } }),
      ),
      http.get(`${API_BASE}/alerts`, () =>
        HttpResponse.json({ data: { parentAttentionCount: waiting } }),
      ),
      http.post(`${API_BASE}/movie-night/asks/:id/:decision`, () => {
        waiting = 0;
        return HttpResponse.json({ data: { id: "m1" }, message: "" });
      }),
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => ({
        count: usePendingApprovalCount().data,
        bell: useAlerts(null).data?.parentAttentionCount,
        decide: useDecideMovieAsk(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.count).toBe(1));
    await waitFor(() => expect(result.current.bell).toBe(1));

    await act(() =>
      result.current.decide.mutateAsync({ id: "m1", decision: "approve" }),
    );

    await waitFor(() => expect(result.current.count).toBe(0));
    await waitFor(() => expect(result.current.bell).toBe(0));
  });

  it("doesn't read the asks while they aren't wanted", async () => {
    let reads = 0;
    server.use(
      http.get(`${API_BASE}/movie-night/asks`, () => {
        reads += 1;
        return HttpResponse.json({ data: [], message: "" });
      }),
    );
    const client = new QueryClient();
    const { rerender, result } = renderHook(
      ({ on }: { on: boolean }) => useMovieAsks(on),
      {
        initialProps: { on: false },
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    );
    expect(result.current.fetchStatus).toBe("idle");
    rerender({ on: true });
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(reads).toBe(1);
  });
});
