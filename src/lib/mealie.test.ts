import { describe, expect, it } from "vitest";
import type { MealSlotEntry } from "@/lib/types";
import {
  ingredientSourceKey,
  mealieDetailToRecipe,
  mealieSlugFromKey,
} from "./mealie";

const quick: MealSlotEntry = {
  id: "e1",
  role: "primary",
  sourceType: "quick",
  recipeId: null,
  title: "Fish tacos",
  imageUrl: null,
  note: null,
};

describe("ingredientSourceKey", () => {
  it("uses FamilyHub's own recipe first", () => {
    expect(
      ingredientSourceKey({
        ...quick,
        sourceType: "recipe",
        recipeId: "r1",
        mealieSlug: "fish-tacos",
      }),
    ).toBe("r1");
  });

  it("falls back to the Mealie link", () => {
    expect(ingredientSourceKey({ ...quick, mealieSlug: "fish-tacos" })).toBe(
      "mealie:fish-tacos",
    );
  });

  it("is null for a quick meal with no link", () => {
    expect(ingredientSourceKey(quick)).toBeNull();
    expect(ingredientSourceKey({ ...quick, mealieSlug: null })).toBeNull();
  });
});

describe("mealieSlugFromKey", () => {
  it("reads only Mealie keys", () => {
    expect(mealieSlugFromKey("mealie:fish-tacos")).toBe("fish-tacos");
    expect(mealieSlugFromKey("r1")).toBeNull();
  });
});

describe("mealieDetailToRecipe", () => {
  it("gives the review the ingredient lines under the Mealie key", () => {
    const recipe = mealieDetailToRecipe({
      slug: "fish-tacos",
      name: "Fish Tacos",
      url: "https://recipes.test/g/home/r/fish-tacos",
      imageUrl: null,
      ingredients: ["1 lb cod", "8 tortillas"],
    });
    expect(recipe.id).toBe("mealie:fish-tacos");
    expect(recipe.title).toBe("Fish Tacos");
    expect(recipe.ingredients).toEqual(["1 lb cod", "8 tortillas"]);
    expect(recipe.sourceUrl).toBe("https://recipes.test/g/home/r/fish-tacos");
  });
});
