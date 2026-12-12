import { useQuery } from "@tanstack/react-query";
import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  ChorePoints,
  ChoresBoard,
  RewardShop,
} from "@/lib/types";
import { useThemeStore } from "@/stores";

/**
 * Nav badge numbers for the loaded individual profile (both 0 in family view):
 * - `choresLeft`: remaining Today chores assigned to this profile
 * - `stars`: available stars (points minus pending reward holds)
 */
export function useProfileNavBadges(): { choresLeft: number; stars: number } {
  const memberId = useThemeStore((state) => state.person?.memberId ?? null);
  const enabled = memberId !== null;

  const { data: board } = useQuery({
    queryKey: ["chores", "board"] as const,
    queryFn: () => httpClient.get<ApiResponse<ChoresBoard>>("/chores/board"),
    enabled,
    staleTime: 5 * 60 * 1000,
  });

  const { data: points } = useQuery({
    queryKey: ["chores", "points"] as const,
    queryFn: () => httpClient.get<ApiResponse<ChorePoints[]>>("/chores/points"),
    enabled,
    staleTime: 30 * 1000,
  });

  const { data: shop } = useQuery({
    queryKey: ["rewards", "shop"] as const,
    queryFn: () => httpClient.get<ApiResponse<RewardShop>>("/rewards"),
    enabled,
    staleTime: 30 * 1000,
  });

  if (!memberId) return { choresLeft: 0, stars: 0 };

  const choresLeft =
    board?.data.today.assignees.find((g) => g.member?.id === memberId)?.summary
      .remaining ?? 0;

  const totalPoints =
    points?.data.find((p) => p.memberId === memberId)?.points ?? 0;
  const heldPoints = (shop?.data.waiting ?? [])
    .filter((r) => r.memberId === memberId)
    .reduce((sum, r) => sum + r.points, 0);
  const stars = Math.max(0, totalPoints - heldPoints);

  return { choresLeft, stars };
}
