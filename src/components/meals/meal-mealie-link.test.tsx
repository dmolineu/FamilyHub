import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MealieRecipeDetail, MealSlot } from "@/lib/types";
import { useMealieStore } from "@/stores";
import { seedMockMealie, setupMswServer } from "@/test/mocks/server";
import { render, renderWithUser, screen } from "@/test/test-utils";
import { MealMealieLink } from "./meal-mealie-link";

setupMswServer();

const FISH_TACOS: MealieRecipeDetail = {
  slug: "fish-tacos",
  name: "Fish Tacos",
  url: "https://recipes.test/g/home/r/fish-tacos",
  imageUrl: null,
  ingredients: ["1 lb cod"],
};

function slot(mealieSlug: string | null): MealSlot {
  return {
    id: "s1",
    weekStartDate: "2026-12-06",
    dayIndex: 3,
    mealType: "dinner",
    primary: {
      id: "e1",
      role: "primary",
      sourceType: "quick",
      recipeId: null,
      title: "Fish tacos",
      imageUrl: null,
      note: null,
      mealieSlug,
    },
    extras: [],
    note: null,
  };
}

beforeEach(() => {
  useMealieStore.setState({ openUrl: null, needsPin: false });
});

describe("MealMealieLink", () => {
  it("shows nothing while Mealie is not set up", async () => {
    const { container } = render(
      <MealMealieLink slot={slot(null)} readOnly={false} onLink={vi.fn()} />,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });

  it("links a dinner to a Mealie recipe picked from a search", async () => {
    seedMockMealie([FISH_TACOS]);
    const onLink = vi.fn();
    const { user } = renderWithUser(
      <MealMealieLink slot={slot(null)} readOnly={false} onLink={onLink} />,
    );

    await user.click(
      await screen.findByRole("button", { name: "Link a Mealie recipe" }),
    );
    await user.type(screen.getByLabelText("Search Mealie recipes"), "fish");
    await user.click(await screen.findByRole("button", { name: "Fish Tacos" }));

    expect(onLink).toHaveBeenCalledWith("fish-tacos");
  });

  it("opens a linked recipe for anyone, with no PIN", async () => {
    seedMockMealie([FISH_TACOS]);
    const { user } = renderWithUser(
      <MealMealieLink slot={slot("fish-tacos")} readOnly onLink={vi.fn()} />,
    );

    await user.click(
      await screen.findByRole("button", { name: "Open the recipe" }),
    );

    expect(useMealieStore.getState().openUrl).toBe(
      "https://recipes.test/g/home/r/fish-tacos",
    );
    expect(useMealieStore.getState().needsPin).toBe(false);
    expect(screen.queryByRole("button", { name: "Unlink" })).toBeNull();
  });

  it("unlinks, and offers this dinner's ingredients for the grocery list", async () => {
    seedMockMealie([FISH_TACOS]);
    const onLink = vi.fn();
    const { user } = renderWithUser(
      <MealMealieLink
        slot={slot("fish-tacos")}
        readOnly={false}
        onLink={onLink}
      />,
    );

    await user.click(await screen.findByRole("button", { name: "Unlink" }));
    expect(onLink).toHaveBeenCalledWith(null);

    await user.click(screen.getByRole("button", { name: "Add ingredients" }));
    expect(await screen.findByDisplayValue("1 lb cod")).toBeInTheDocument();
  });
});
