import type { ApiResponse } from "./api-response";

export interface RecipeSummary {
  id: string;
  title: string;
  imageUrl: string | null;
  favorite: boolean;
  tags: string[];
  updatedAt: string;
  mealieSlug?: string | null;
}

export interface RecipeDetail extends RecipeSummary {
  ingredients: string[];
  instructions: string[];
  note: string | null;
  sourceUrl: string | null;
  /** Ingredients whose food is marked On Hand in Mealie (unchecked by default when adding to groceries). */
  onHandIngredients?: string[];
  /** Original serving count of this recipe (e.g. 4). */
  servings?: number | null;
}

export interface CreateRecipeRequest {
  title: string;
  imageUrl?: string | null;
  ingredients?: string[];
  instructions?: string[];
  note?: string | null;
  sourceUrl?: string | null;
  tags?: string[];
  favorite?: boolean;
}

export interface UpdateRecipeRequest {
  title?: string;
  imageUrl?: string | null;
  ingredients?: string[];
  instructions?: string[];
  note?: string | null;
  sourceUrl?: string | null;
  tags?: string[];
  favorite?: boolean;
}

/** Outcome of POST /recipes/starter-pack. */
export interface StarterRecipesResponse {
  added: number;
  skipped: number;
}

/** A bundled recipe pack the family can add in one tap. */
export interface RecipePack {
  id: string;
  name: string;
  description: string;
  recipeCount: number;
}

export interface ImportRecipeRequest {
  url: string;
}

export type RecipesApiResponse = ApiResponse<RecipeSummary[]>;
export type RecipeDetailApiResponse = ApiResponse<RecipeDetail>;
