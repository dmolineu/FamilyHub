import { describe, expect, it } from "vitest";
import type { MealBoard, MealSlot } from "@/lib/types";
import { mealByDate } from "./meal-calendar";

function slot(
  dayIndex: number,
  mealType: MealSlot["mealType"],
  title: string,
): MealSlot {
  return {
    id: `${dayIndex}-${mealType}`,
    weekStartDate: "2026-11-29",
    dayIndex,
    mealType,
    primary: {
      id: `e-${dayIndex}-${mealType}`,
      role: "primary",
      sourceType: "quick",
      recipeId: null,
      title,
      imageUrl: null,
      note: null,
    },
    extras: [],
    note: null,
  };
}

const BOARD: MealBoard = {
  weekStartDate: "2026-11-29",
  days: [
    {
      date: "2026-11-29",
      dayIndex: 0,
      slots: [slot(0, "breakfast", "Pancakes"), slot(0, "dinner", "Tacos")],
    },
    { date: "2026-11-30", dayIndex: 1, slots: [slot(1, "lunch", "Wraps")] },
    { date: "2026-12-01", dayIndex: 2, slots: [] },
  ],
};

describe("mealByDate", () => {
  it("names each day's dinner, or the first meal planned when there is no dinner", () => {
    const meals = mealByDate([BOARD]);
    expect(meals.get("2026-11-29")).toBe("Tacos");
    expect(meals.get("2026-11-30")).toBe("Wraps");
    expect(meals.has("2026-12-01")).toBe(false);
  });

  it("skips boards still loading", () => {
    expect(mealByDate([undefined, BOARD]).size).toBe(2);
  });
});
