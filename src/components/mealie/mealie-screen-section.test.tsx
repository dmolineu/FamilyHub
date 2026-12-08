import { beforeEach, describe, expect, it } from "vitest";
import { useMealieStore } from "@/stores";
import { seedMockMealie, setupMswServer } from "@/test/mocks/server";
import { render, renderWithUser, screen } from "@/test/test-utils";
import { MealieScreenSection } from "./mealie-screen-section";

setupMswServer();

beforeEach(() => {
  useMealieStore.setState({ returnMinutes: 20 });
});

describe("MealieScreenSection", () => {
  it("sets how long Mealie stays open on this screen", async () => {
    seedMockMealie();
    const { user } = renderWithUser(<MealieScreenSection />);

    const select = await screen.findByLabelText("Go back to FamilyHub after");
    expect(select).toHaveValue("20");
    await user.selectOptions(select, "45");

    expect(useMealieStore.getState().returnMinutes).toBe(45);
  });

  it("is hidden while Mealie is not set up", async () => {
    const { container } = render(<MealieScreenSection />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });
});
