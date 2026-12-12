import { useQuery } from "@tanstack/react-query";
import { httpClient } from "@/api/client";
import type { ApiResponse, ChoresBoard } from "@/lib/types";
import { useThemeStore } from "@/stores";

/** Remaining Today chores for the loaded individual profile, or 0 in family view. */
export function useProfileRemainingChores(): number {
  const memberId = useThemeStore((state) => state.person?.memberId ?? null);
  const { data } = useQuery({
    queryKey: ["chores", "board"] as const,
    queryFn: () => httpClient.get<ApiResponse<ChoresBoard>>("/chores/board"),
    enabled: memberId !== null,
    staleTime: 5 * 60 * 1000,
  });
  if (!memberId) return 0;
  return (
    data?.data.today.assignees.find((g) => g.member?.id === memberId)?.summary
      .remaining ?? 0
  );
}
