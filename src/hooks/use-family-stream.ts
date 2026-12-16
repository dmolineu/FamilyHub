import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AUTH_TOKEN_STORAGE_KEY } from "@/lib/constants";

const TOPIC_QUERY_KEYS: Record<string, ReadonlyArray<readonly string[]>> = {
  chores: [["chores"], ["alerts"]],
  approvals: [["chores"], ["rewards"], ["alerts"]],
  rewards: [["rewards"], ["alerts"]],
  inbox: [["inbox"], ["alerts"]],
  calendar: [["events"], ["alerts"]],
  messages: [["wall-messages"], ["alerts"]],
  games: [["games"], ["alerts"]],
  alerts: [["alerts"]],
  thermostat: [["thermostat"]],
  extensions: [["extensions"]],
  // A waiting ask is also one more for the parents to approve.
  "movie-asks": [["movie-night", "asks"], ["chores", "approvals"], ["alerts"]],
};

/**
 * Connects to `/api/stream` via authenticated `fetch` streaming (never putting
 * the JWT in a query string) and invalidates matching TanStack Query caches on
 * live server events. Reconnects with exponential backoff on drop.
 */
export function useFamilyStream(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    let token: string | null = null;
    try {
      token = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    } catch {
      token = null;
    }
    if (!enabled || !token || typeof fetch !== "function") return;
    // Skip SSE inside jsdom unit tests where ReadableStream / /api/stream is unmocked
    if (import.meta.env.MODE === "test") return;

    let cancelled = false;
    let attempt = 0;
    let controller: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      if (cancelled) return;
      controller = new AbortController();
      try {
        const res = await fetch("/api/stream", {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          throw new Error(`Stream HTTP ${res.status}`);
        }
        attempt = 0;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText) continue;
            try {
              const parsed = JSON.parse(jsonText) as { topic?: string };
              if (parsed.topic) {
                const keys = TOPIC_QUERY_KEYS[parsed.topic] ?? [["alerts"]];
                for (const key of keys) {
                  void queryClient.invalidateQueries({ queryKey: key });
                }
              }
            } catch {
              // Ignore non-JSON heartbeat frames
            }
          }
        }
      } catch {
        // Reconnect below unless cancelled
      }
      if (!cancelled) {
        const delayMs = Math.min(30_000, 1500 * 2 ** Math.min(attempt, 4));
        attempt += 1;
        retryTimer = setTimeout(() => void connect(), delayMs);
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      controller?.abort();
    };
  }, [enabled, queryClient]);
}
