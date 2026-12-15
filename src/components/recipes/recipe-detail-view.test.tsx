import { describe, expect, it, vi } from "vitest";
import { useDisplayStore } from "@/stores/display-store";
import { testRecipeDetail } from "@/test/fixtures/recipes";
import { act, fireEvent, render, screen } from "@/test/test-utils";
import { RecipeDetailView } from "./recipe-detail-view";

describe("RecipeDetailView", () => {
  it("renders recipe content and Back button when no action handlers are provided", () => {
    render(<RecipeDetailView recipe={testRecipeDetail} onBack={vi.fn()} />);

    // Content always present
    expect(
      screen.getByRole("heading", { name: testRecipeDetail.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Ingredients" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Instructions" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Back to recipes" }),
    ).toBeInTheDocument();

    // Action buttons absent when handlers not provided
    expect(
      screen.queryByRole("button", { name: "Edit recipe" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add to Meals" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: `Favorite recipe: ${testRecipeDetail.title}`,
      }),
    ).not.toBeInTheDocument();
  });

  it("links to the recipe's source, but not on the wall, which has no way back", () => {
    render(
      <RecipeDetailView
        recipe={{ ...testRecipeDetail, sourceUrl: "https://example.com/soup" }}
        onBack={vi.fn()}
      />,
    );
    const link = { name: "View source" };
    expect(screen.getByRole("link", link)).toBeInTheDocument();
    try {
      act(() => useDisplayStore.setState({ mode: "wall" }));
      expect(screen.queryByRole("link", link)).not.toBeInTheDocument();
    } finally {
      act(() => useDisplayStore.setState({ mode: "standard" }));
    }
  });

  it("renders all action buttons when all handlers are provided", () => {
    render(
      <RecipeDetailView
        recipe={testRecipeDetail}
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onAddToMeals={vi.fn()}
        onToggleFavorite={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Back to recipes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit recipe" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add to Meals" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `Favorite recipe: ${testRecipeDetail.title}`,
      }),
    ).toBeInTheDocument();
  });

  it("renders only the Edit button when only onEdit is provided", () => {
    render(
      <RecipeDetailView
        recipe={testRecipeDetail}
        onBack={vi.fn()}
        onEdit={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Edit recipe" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add to Meals" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: `Favorite recipe: ${testRecipeDetail.title}`,
      }),
    ).not.toBeInTheDocument();
  });

  it("renders only the Favorite button when only onToggleFavorite is provided", () => {
    render(
      <RecipeDetailView
        recipe={testRecipeDetail}
        onBack={vi.fn()}
        onToggleFavorite={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Edit recipe" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add to Meals" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `Favorite recipe: ${testRecipeDetail.title}`,
      }),
    ).toBeInTheDocument();
  });

  it("falls back to No photo placeholder when the recipe image fails to load", () => {
    // testRecipeDetail has imageUrl set, so the img is rendered initially
    render(<RecipeDetailView recipe={testRecipeDetail} onBack={vi.fn()} />);

    const img = screen.getByRole("img", { name: testRecipeDetail.title });
    expect(img).toBeInTheDocument();

    fireEvent.error(img);

    expect(
      screen.queryByRole("img", { name: testRecipeDetail.title }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("No photo")).toBeInTheDocument();
  });

  it("offers to add the ingredients to a grocery list", () => {
    const onAddToList = vi.fn();
    render(
      <RecipeDetailView
        recipe={testRecipeDetail}
        onBack={vi.fn()}
        onAddToList={onAddToList}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Add to grocery list" }),
    );
    expect(onAddToList).toHaveBeenCalledTimes(1);
  });

  it("offers no grocery list for a recipe without ingredients", () => {
    render(
      <RecipeDetailView
        recipe={{ ...testRecipeDetail, ingredients: [] }}
        onBack={vi.fn()}
        onAddToList={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Add to grocery list" }),
    ).not.toBeInTheDocument();
  });
});
