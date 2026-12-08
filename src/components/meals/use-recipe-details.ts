import { useQueries } from "@tanstack/react-query";
import { ApiException } from "@/api/client";
import { mealieKeys } from "@/api/hooks/use-mealie";
import { recipesKeys } from "@/api/hooks/use-recipes";
import { mealieService, recipesService } from "@/api/services";
import { mealieDetailToRecipe, mealieSlugFromKey } from "@/lib/mealie";
import type { RecipeDetail } from "@/lib/types";
import type { RecipeResolution } from "./meal-ingredient-extraction";

/**
 * The query for one ingredient key: FamilyHub's own recipe by id, or a Mealie recipe
 * ("mealie:<slug>") read through the server and put in the same shape.
 */
export function recipeDetailQuery(key: string): {
  queryKey: readonly unknown[];
  queryFn: () => Promise<{ data: RecipeDetail }>;
} {
  const slug = mealieSlugFromKey(key);
  if (slug !== null) {
    return {
      queryKey: mealieKeys.recipe(slug),
      queryFn: async () => ({
        data: mealieDetailToRecipe((await mealieService.getRecipe(slug)).data),
      }),
    };
  }
  return {
    queryKey: recipesKeys.detail(key),
    queryFn: () => recipesService.getRecipe(key),
  };
}

/**
 * Resolve `RecipeDetail` for a variable number of ingredient keys with a single
 * hook call. Using `useQueries` (rather than mapping `useRecipe` over the ids)
 * keeps the Rules of Hooks intact when the id set changes between renders.
 *
 * Each key maps to a {@link RecipeResolution} the review model understands:
 *   - loaded  → detail available
 *   - missing → 404 (deleted recipe) → honest "no recipe ingredients"
 *   - error   → any other failure → retryable per-meal error row
 */
export function useRecipeDetails(recipeIds: string[]): {
  resolutionsById: Record<string, RecipeResolution>;
  isLoading: boolean;
} {
  const results = useQueries({
    queries: recipeIds.map((id) => recipeDetailQuery(id)),
  });

  const resolutionsById: Record<string, RecipeResolution> = {};
  let isLoading = false;
  results.forEach((result, index) => {
    const id = recipeIds[index];
    if (result.isPending) {
      isLoading = true;
    } else if (result.isSuccess) {
      resolutionsById[id] = { status: "loaded", detail: result.data.data };
    } else if (
      result.error instanceof ApiException &&
      result.error.status === 404
    ) {
      resolutionsById[id] = { status: "missing" };
    } else {
      resolutionsById[id] = { status: "error" };
    }
  });

  return { resolutionsById, isLoading };
}
