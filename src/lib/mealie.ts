import type {
  MealieRecipeDetail,
  MealSlotEntry,
  RecipeDetail,
} from "@/lib/types";

/**
 * Ingredient lookups key a Mealie recipe as "mealie:<slug>", beside FamilyHub's own
 * recipe ids (UUIDs), so one review can hold both kinds without the two colliding.
 */
const MEALIE_KEY_PREFIX = "mealie:";

/**
 * Where a planned meal's ingredients come from: FamilyHub's own recipe first, then a
 * linked Mealie recipe, else nowhere (a quick meal).
 */
export function ingredientSourceKey(entry: MealSlotEntry): string | null {
  if (entry.sourceType === "recipe" && entry.recipeId) return entry.recipeId;
  if (entry.mealieSlug) return `${MEALIE_KEY_PREFIX}${entry.mealieSlug}`;
  return null;
}

/** The Mealie slug in an ingredient key, or null for a FamilyHub recipe id. */
export function mealieSlugFromKey(key: string): string | null {
  return key.startsWith(MEALIE_KEY_PREFIX)
    ? key.slice(MEALIE_KEY_PREFIX.length)
    : null;
}

/**
 * A Mealie recipe in FamilyHub's recipe shape, so the add-ingredients review (merging,
 * picking rows, choosing the list) treats it like any other recipe.
 */
export function mealieDetailToRecipe(detail: MealieRecipeDetail): RecipeDetail {
  return {
    id: `${MEALIE_KEY_PREFIX}${detail.slug}`,
    title: detail.name,
    imageUrl: detail.imageUrl,
    favorite: false,
    tags: [],
    updatedAt: "",
    ingredients: detail.ingredients,
    instructions: [],
    note: null,
    sourceUrl: detail.url,
    onHandIngredients: detail.onHandIngredients,
  };
}
