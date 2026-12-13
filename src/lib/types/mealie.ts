import type { ApiResponse } from "./api-response";

/** Whether this server has Mealie set up, and where a browser opens it. */
export interface MealieConfig {
  enabled: boolean;
  /** e.g. https://recipes.example.com; null while Mealie is off. */
  webUrl: string | null;
  /** A recipe's page is this plus its slug; null while Mealie is off. */
  recipeUrlPrefix: string | null;
}

/** A Mealie recipe in a search. */
export interface MealieRecipe {
  slug: string;
  name: string;
  url: string;
  imageUrl: string | null;
}

/** A Mealie recipe with its ingredient lines. */
export interface MealieRecipeDetail extends MealieRecipe {
  ingredients: string[];
  onHandIngredients?: string[];
}

export type MealieConfigApiResponse = ApiResponse<MealieConfig>;
export type MealieRecipesApiResponse = ApiResponse<MealieRecipe[]>;
export type MealieRecipeDetailApiResponse = ApiResponse<MealieRecipeDetail>;
