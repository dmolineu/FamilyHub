import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";
import { FAMILY_DATA_REFRESH_MS } from "@/api/live-refresh";
import { mealsService } from "@/api/services";
import { mealByDate } from "@/lib/meal-calendar";
import {
  addWeeksLocal,
  formatLocalDate,
  getWeekStartSunday,
  parseLocalDate,
} from "@/lib/time-utils";
import type {
  DuplicateMealSlotRequest,
  MealBoardApiResponse,
  MealSlotApiResponse,
  MoveMealSlotRequest,
  RemoveMealSlotRequest,
  SaveMealPlanRequest,
  UpsertMealSlotRequest,
} from "@/lib/types";

export const mealsKeys = {
  all: ["meals"] as const,
  board: (weekStartDate: string) =>
    [...mealsKeys.all, "board", weekStartDate] as const,
};

function invalidateBoard(
  queryClient: ReturnType<typeof useQueryClient>,
  weekStartDate: string,
) {
  queryClient.invalidateQueries({ queryKey: mealsKeys.board(weekStartDate) });
}

function cacheBoard(
  queryClient: ReturnType<typeof useQueryClient>,
  response: MealBoardApiResponse,
) {
  queryClient.setQueryData(
    mealsKeys.board(response.data.weekStartDate),
    response,
  );
}

export function useMealsBoard(weekStartDate: string) {
  return useQuery({
    queryKey: mealsKeys.board(weekStartDate),
    queryFn: () => mealsService.getBoard(weekStartDate),
    refetchInterval: FAMILY_DATA_REFRESH_MS,
  });
}

/**
 * The meal to show on each calendar day from `start` to `end` (by "yyyy-mm-dd"):
 * the day's dinner, or its first planned meal. Fetches each meal week the range
 * touches through the same cache as the Meals screen, so a plan changed there
 * shows on the calendar at once. Nothing is fetched while `enabled` is false.
 */
export function useMealsByDate(
  start: Date,
  end: Date,
  enabled: boolean,
): Map<string, string> {
  // Keyed on the dates' text, so a new Date for the same day refetches nothing.
  const startKey = formatLocalDate(getWeekStartSunday(start));
  const endKey = formatLocalDate(end);
  const weeks = useMemo(() => {
    const result: string[] = [];
    let week = parseLocalDate(startKey);
    while (formatLocalDate(week) <= endKey && result.length < 8) {
      result.push(formatLocalDate(week));
      week = addWeeksLocal(week, 1);
    }
    return result;
  }, [startKey, endKey]);
  const results = useQueries({
    queries: weeks.map((week) => ({
      queryKey: mealsKeys.board(week),
      queryFn: () => mealsService.getBoard(week),
      refetchInterval: FAMILY_DATA_REFRESH_MS,
      enabled,
    })),
  });
  const boards = results.map((result) =>
    enabled ? result.data?.data : undefined,
  );
  const boardsKey = results
    .map((result) => (enabled ? result.dataUpdatedAt : 0))
    .join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: boardsKey tracks every board
  return useMemo(() => mealByDate(boards), [boardsKey]);
}

export function useUpsertMealSlot(callbacks?: {
  onSuccess?: (data: MealSlotApiResponse) => void;
  onError?: (error: Error) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: UpsertMealSlotRequest) =>
      mealsService.upsertSlot(request),
    onSuccess: (response, request) => {
      invalidateBoard(queryClient, request.weekStartDate);
      callbacks?.onSuccess?.(response);
    },
    onError: (error) => {
      callbacks?.onError?.(
        error instanceof Error ? error : new Error(String(error)),
      );
    },
  });
}

export function useSaveMealPlan(callbacks?: {
  onSuccess?: (data: MealBoardApiResponse) => void;
  onError?: (error: Error) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: SaveMealPlanRequest) =>
      mealsService.savePlan(request),
    onSuccess: (response, request) => {
      cacheBoard(queryClient, response);
      invalidateBoard(queryClient, request.weekStartDate);
      callbacks?.onSuccess?.(response);
    },
    onError: (error) => {
      callbacks?.onError?.(
        error instanceof Error ? error : new Error(String(error)),
      );
    },
  });
}

export function useMoveMealSlot(callbacks?: {
  onSuccess?: (data: MealBoardApiResponse) => void;
  onError?: (error: Error) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: MoveMealSlotRequest) =>
      mealsService.moveSlot(request),
    onSuccess: (response, request) => {
      cacheBoard(queryClient, response);
      invalidateBoard(queryClient, request.sourceWeekStartDate);
      invalidateBoard(queryClient, request.destinationWeekStartDate);
      callbacks?.onSuccess?.(response);
    },
    onError: (error) => {
      callbacks?.onError?.(
        error instanceof Error ? error : new Error(String(error)),
      );
    },
  });
}

export function useDuplicateMealSlot(callbacks?: {
  onSuccess?: (data: MealBoardApiResponse) => void;
  onError?: (error: Error) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: DuplicateMealSlotRequest) =>
      mealsService.duplicateSlot(request),
    onSuccess: (response, request) => {
      cacheBoard(queryClient, response);
      invalidateBoard(queryClient, request.sourceWeekStartDate);
      invalidateBoard(queryClient, request.destinationWeekStartDate);
      callbacks?.onSuccess?.(response);
    },
    onError: (error) => {
      callbacks?.onError?.(
        error instanceof Error ? error : new Error(String(error)),
      );
    },
  });
}

export function useRemoveMealSlot(callbacks?: {
  onSuccess?: (data: MealBoardApiResponse) => void;
  onError?: (error: Error) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: RemoveMealSlotRequest) =>
      mealsService.removeSlot(request),
    onSuccess: (response, request) => {
      cacheBoard(queryClient, response);
      invalidateBoard(queryClient, request.weekStartDate);
      callbacks?.onSuccess?.(response);
    },
    onError: (error) => {
      callbacks?.onError?.(
        error instanceof Error ? error : new Error(String(error)),
      );
    },
  });
}
