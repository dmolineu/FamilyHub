import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { httpClient } from "@/api/client";
import { mealsKeys } from "@/api/hooks/use-meals";
import type { ApiResponse } from "@/lib/types";

/** One proposed dinner. dayIndex 0 is the week's Sunday. */
export interface AutoDraftDay {
  date: string;
  dayIndex: number;
  busyEvening: boolean;
  recipeId: string;
  recipeTitle: string;
  reason: string;
}

export interface AutoDraftPreview {
  weekStartDate: string;
  days: AutoDraftDay[];
  /** Days that already had a dinner and were left alone. */
  alreadyPlanned: string[];
}

export interface AutoDraftApplyResult {
  added: number[];
  skipped: number[];
}

/** Whether the server can auto-draft (a model and Mealie set up). */
export function useAutoDraftStatus() {
  return useQuery({
    queryKey: ["meals", "auto-draft", "status"],
    queryFn: () =>
      httpClient.get<ApiResponse<{ available: boolean; reason: string }>>(
        "/meals/auto-draft/status",
      ),
    select: (response) => response.data,
    staleTime: 10 * 60_000,
  });
}

/** Asks for a proposed week; writes nothing. */
export function useAutoDraftPreview() {
  return useMutation({
    mutationFn: (weekStartDate: string) =>
      httpClient.post<ApiResponse<AutoDraftPreview>>(
        "/meals/auto-draft/preview",
        { weekStartDate },
      ),
  });
}

/** Writes the kept dinners to the meal plan, then refreshes that week's board. */
export function useAutoDraftApply() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      weekStartDate: string;
      days: { dayIndex: number; recipeId: string }[];
    }) =>
      httpClient.post<ApiResponse<AutoDraftApplyResult>>(
        "/meals/auto-draft/apply",
        body,
      ),
    onSuccess: (_result, body) => {
      void queryClient.invalidateQueries({
        queryKey: mealsKeys.board(body.weekStartDate),
      });
    },
  });
}
