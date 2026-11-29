import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import type { WallMessage } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  useDismissWallMessage,
  useSendWallMessage,
  useWallMessages,
  wallMessageKeys,
} from "./use-wall-messages";

const dinner: WallMessage = {
  id: "msg-1",
  text: "Dinner in 10 minutes!",
  fromMemberId: "member-1",
  fromName: "Mom",
  createdAt: "2026-11-29T23:00:00Z",
};

describe("wall message hooks", () => {
  setupMswServer();
  let queryClient: QueryClient;

  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
        mutations: { retry: false },
      },
    });
  });

  it("lists the messages still up", async () => {
    server.use(
      http.get(`${API_BASE}/wall-messages`, () =>
        HttpResponse.json({ data: [dinner], message: "" }),
      ),
    );

    const { result } = renderHook(() => useWallMessages(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual([dinner]));
  });

  it("sends a message and refreshes the list", async () => {
    let captured: unknown;
    server.use(
      http.post(`${API_BASE}/wall-messages`, async ({ request }) => {
        captured = await request.json();
        return HttpResponse.json(
          { data: dinner, message: "Message sent" },
          { status: 201 },
        );
      }),
    );
    queryClient.setQueryData(wallMessageKeys.active(), {
      data: [],
      message: "",
    });

    const { result } = renderHook(() => useSendWallMessage(), { wrapper });
    result.current.mutate({
      text: "Dinner in 10 minutes!",
      fromMemberId: "member-1",
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(captured).toEqual({
      text: "Dinner in 10 minutes!",
      fromMemberId: "member-1",
    });
    expect(
      queryClient.getQueryState(wallMessageKeys.active())?.isInvalidated,
    ).toBe(true);
  });

  it("takes a dismissed message off at once", async () => {
    let dismissed = "";
    server.use(
      http.post(`${API_BASE}/wall-messages/:id/dismiss`, ({ params }) => {
        dismissed = String(params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    queryClient.setQueryData(wallMessageKeys.active(), {
      data: [dinner],
      message: "",
    });

    const { result } = renderHook(() => useDismissWallMessage(), { wrapper });
    result.current.mutate("msg-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(dismissed).toBe("msg-1");
    expect(
      queryClient.getQueryData<{ data: WallMessage[] }>(
        wallMessageKeys.active(),
      )?.data,
    ).toEqual([]);
  });
});
