import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FAMILY_DATA_REFRESH_MS } from "@/api/live-refresh";
import { wallMessagesService } from "@/api/services";
import { assertOnlineForWrite } from "@/lib/offline/read-only-guard";
import type {
  ApiResponse,
  SendWallMessageRequest,
  WallMessage,
} from "@/lib/types";

export const wallMessageKeys = {
  all: ["wall-messages"] as const,
  active: () => [...wallMessageKeys.all, "active"] as const,
};

/**
 * The messages still up, newest first. Refetched like other family data, so a
 * message sent from a phone reaches the wall within a minute.
 */
export function useWallMessages(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: wallMessageKeys.active(),
    queryFn: () => wallMessagesService.getActive(),
    select: (response: ApiResponse<WallMessage[]>) => response.data,
    refetchInterval: FAMILY_DATA_REFRESH_MS,
    staleTime: 15 * 1000,
    enabled: options.enabled ?? true,
  });
}

/** Sends a message to the wall. */
export function useSendWallMessage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: SendWallMessageRequest) => {
      assertOnlineForWrite();
      return wallMessagesService.send(request);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wallMessageKeys.active() });
    },
  });
}

/** Takes a message off the wall on every screen; it disappears here at once. */
export function useDismissWallMessage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => {
      assertOnlineForWrite();
      return wallMessagesService.dismiss(id);
    },
    onSuccess: (_result, id) => {
      queryClient.setQueryData<ApiResponse<WallMessage[]>>(
        wallMessageKeys.active(),
        (current) =>
          current
            ? { ...current, data: current.data.filter((m) => m.id !== id) }
            : current,
      );
    },
  });
}
