import { httpClient } from "@/api/client";
import type {
  MealieConfigApiResponse,
  MealieRecipeDetailApiResponse,
  MealieRecipesApiResponse,
} from "@/lib/types";

/** The family's Mealie recipe box, read through the FamilyHub server (it holds the token). */
export const mealieService = {
  getConfig(): Promise<MealieConfigApiResponse> {
    return httpClient.get<MealieConfigApiResponse>("/mealie/config");
  },

  searchRecipes(query: string): Promise<MealieRecipesApiResponse> {
    return httpClient.get<MealieRecipesApiResponse>(
      `/mealie/recipes?search=${encodeURIComponent(query)}`,
    );
  },

  getRecipe(slug: string): Promise<MealieRecipeDetailApiResponse> {
    return httpClient.get<MealieRecipeDetailApiResponse>(
      `/mealie/recipes/${encodeURIComponent(slug)}`,
    );
  },
};
