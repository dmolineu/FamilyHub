import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiException } from "@/api/client";
import { choreKeys } from "@/api/hooks/use-chores";
import { FAMILY_DATA_REFRESH_MS } from "@/api/live-refresh";
import { gamesService } from "@/api/services";
import { assertOnlineForWrite } from "@/lib/offline/read-only-guard";
import type {
  ApiResponse,
  ExtendGameSessionRequest,
  GameBestScore,
  GameScoreResult,
  GameSession,
  GameSettings,
  GameSettingsUpdate,
  StartGameSessionRequest,
  SubmitGameScoreRequest,
} from "@/lib/types";

export const gameKeys = {
  all: ["games"] as const,
  settings: () => [...gameKeys.all, "settings"] as const,
  active: () => [...gameKeys.all, "active"] as const,
  scores: () => [...gameKeys.all, "scores"] as const,
};

/** Prices and limits. */
export function useGameSettings() {
  return useQuery({
    queryKey: gameKeys.settings(),
    queryFn: () => gamesService.getSettings(),
    select: (response: ApiResponse<GameSettings>) => response.data,
    staleTime: 60 * 1000,
  });
}

/** Sessions running now, refreshed like other family data so every screen agrees. */
export function useActiveGameSessions() {
  return useQuery({
    queryKey: gameKeys.active(),
    queryFn: () => gamesService.getActive(),
    select: (response: ApiResponse<GameSession[]>) => response.data,
    refetchInterval: FAMILY_DATA_REFRESH_MS,
    staleTime: 15 * 1000,
  });
}

/** Buys play time; balances and the running sessions refresh. */
export function useStartGameSession() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<GameSession>,
    ApiException,
    StartGameSessionRequest
  >({
    mutationFn: (request) => {
      assertOnlineForWrite();
      return gamesService.start(request);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gameKeys.active() });
      queryClient.invalidateQueries({ queryKey: choreKeys.points() });
    },
  });
}

/** Adds time to a session; balances and the running sessions refresh. */
export function useExtendGameSession() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<GameSession>,
    ApiException,
    { id: string; request: ExtendGameSessionRequest }
  >({
    mutationFn: ({ id, request }) => {
      assertOnlineForWrite();
      return gamesService.extend(id, request);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gameKeys.active() });
      queryClient.invalidateQueries({ queryKey: choreKeys.points() });
    },
  });
}

/** Ends a session early (no refund). */
export function useEndGameSession() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiException, { id: string; memberId: string }>({
    mutationFn: ({ id, memberId }) => gamesService.end(id, memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gameKeys.active() });
    },
  });
}

/** A parent changes prices or limits with their PIN. */
export function useUpdateGameSettings() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<GameSettings>,
    ApiException,
    GameSettingsUpdate
  >({
    mutationFn: (request) => {
      assertOnlineForWrite();
      return gamesService.updateSettings(request);
    },
    onSuccess: (response) => {
      queryClient.setQueryData(gameKeys.settings(), response);
    },
  });
}

/**
 * The family's best scores. A server without the leaderboard answers 404: then there is
 * simply no board, so no retries and no error shown.
 */
export function useGameScores() {
  return useQuery({
    queryKey: gameKeys.scores(),
    queryFn: () => gamesService.getScores(),
    select: (response: ApiResponse<GameBestScore[]>) => response.data,
    staleTime: 60 * 1000,
    retry: false,
  });
}

/** Sends a round's score; the board refreshes when it is saved. */
export function useSubmitGameScore() {
  const queryClient = useQueryClient();
  return useMutation<GameScoreResult, ApiException, SubmitGameScoreRequest>({
    mutationFn: async (request) =>
      (await gamesService.submitScore(request)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: gameKeys.scores() });
    },
  });
}
