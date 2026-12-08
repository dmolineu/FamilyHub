import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { mealieService } from "@/api/services/mealie.service";

export const mealieKeys = {
  all: ["mealie"] as const,
  config: () => [...mealieKeys.all, "config"] as const,
  search: (query: string) => [...mealieKeys.all, "search", query] as const,
  recipe: (slug: string) => [...mealieKeys.all, "recipe", slug] as const,
};

const ONE_HOUR = 60 * 60 * 1000;

/** Whether this server has Mealie, and where it opens. Server settings: rarely change. */
export function useMealieConfig() {
  return useQuery({
    queryKey: mealieKeys.config(),
    queryFn: mealieService.getConfig,
    staleTime: ONE_HOUR,
  });
}

/** Mealie recipes whose name matches, while `enabled` (the picker is open). */
export function useMealieSearch(query: string, enabled: boolean) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: mealieKeys.search(trimmed),
    queryFn: () => mealieService.searchRecipes(trimmed),
    enabled,
    placeholderData: keepPreviousData,
  });
}
