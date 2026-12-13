import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "@/stores";
import { renderWithUser, screen } from "@/test/test-utils";
import { MealsModeToggle } from "./meals-mode-toggle";

// Recipes lives inside Meals (user, 2026-12-13): a two-part toggle swaps the views.
describe("MealsModeToggle", () => {
  beforeEach(() => {
    useAppStore.setState({ activeModule: "meals" });
  });

  it("shows Meal Planning and Recipes, with the current view pressed", () => {
    renderWithUser(<MealsModeToggle current="meals" />);

    const group = screen.getByRole("group", { name: "Meals view" });
    expect(group).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Meal Planning" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Recipes" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("switches to Recipes", async () => {
    const { user } = renderWithUser(<MealsModeToggle current="meals" />);

    await user.click(screen.getByRole("button", { name: "Recipes" }));
    expect(useAppStore.getState().activeModule).toBe("recipes");
  });

  it("from Recipes, presses Recipes and switches back to Meal Planning", async () => {
    useAppStore.setState({ activeModule: "recipes" });
    const { user } = renderWithUser(<MealsModeToggle current="recipes" />);

    expect(screen.getByRole("button", { name: "Recipes" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Meal Planning" }));
    expect(useAppStore.getState().activeModule).toBe("meals");
  });

  it("uses wall-sized touch targets", () => {
    renderWithUser(<MealsModeToggle current="meals" />);
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveClass("min-h-11");
    }
  });
});
