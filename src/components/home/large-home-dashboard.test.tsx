import { afterEach, beforeEach } from "vitest";
import { createTestEventResponse, testMembers } from "@/test/fixtures";
import {
  resetMockEvents,
  seedMockEvents,
  setupMswServer,
} from "@/test/mocks/server";
import { render, screen, seedFamilyStore, within } from "@/test/test-utils";
import { LargeHomeDashboard } from "./large-home-dashboard";

/**
 * The wall's Home sorts by one rule: the right column is about time (today,
 * tomorrow, countdowns, birthdays), the left about now and doing.
 */
describe("LargeHomeDashboard layout", () => {
  setupMswServer();
  const now = new Date(2026, 3, 25, 9, 0, 0, 0);

  beforeEach(() => {
    seedFamilyStore({ name: "Test Family", members: testMembers });
    seedMockEvents([
      createTestEventResponse({
        id: "today",
        title: "School pickup",
        date: "2026-04-25",
        startTime: "9:45 AM",
        endTime: "10:15 AM",
        memberId: testMembers[0].id,
      }),
    ]);
  });

  afterEach(() => {
    resetMockEvents();
  });

  it("shows birthdays in the right column, below today's events", async () => {
    render(<LargeHomeDashboard nowOverride={now} />);

    const rail = await screen.findByRole("complementary", {
      name: "Today and coming up",
    });
    const today = within(rail).getByRole("heading", { name: "Today" });
    const birthdays = within(rail).getByRole("region", { name: "Birthdays" });
    expect(
      today.compareDocumentPosition(birthdays) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("leads the left column with what is happening now, then the household status", async () => {
    render(<LargeHomeDashboard nowOverride={now} />);

    const hero = await screen.findByRole("region", { name: "Home status" });
    const status = screen.getByRole("region", { name: "Household status" });
    expect(
      hero.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Nothing else sits above the hero in its column.
    const column = screen.getByTestId("large-home-main");
    const firstSection = column.querySelector("section");
    expect(firstSection).toBe(hero);
  });

  it("drops the page title the header already gives", async () => {
    render(<LargeHomeDashboard nowOverride={now} />);

    await screen.findByRole("region", { name: "Home status" });
    expect(
      screen.queryByRole("heading", { level: 1, name: "Home" }),
    ).not.toBeInTheDocument();
  });
});
