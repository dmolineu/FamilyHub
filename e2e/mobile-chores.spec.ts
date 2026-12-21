import { expect, test } from "@playwright/test";
import {
  createChoreTemplate,
  registerFamily,
  seedBrowserAuth,
} from "./helpers/api-helpers";
import { clearStorage, waitForHydration } from "./helpers/test-helpers";

test.describe("Mobile Chores", () => {
  test.beforeEach(async ({ page, isMobile }) => {
    test.skip(!isMobile, "Mobile-only tests");

    await page.goto("/");
    await clearStorage(page);
  });

  test("family can create, complete, uncomplete, and archive a recurring chore", async ({
    page,
    request,
  }) => {
    const registration = await registerFamily(request, {
      familyName: "Chore Test Family",
      members: [
        { name: "Leo", color: "coral" },
        { name: "Maya", color: "teal" },
      ],
    });

    await seedBrowserAuth(page, registration);
    await page.reload();
    await waitForHydration(page);

    const nav = page.getByRole("navigation", { name: /primary/i });
    await nav.getByRole("button", { name: "Chores" }).click();
    await expect(
      page.getByRole("heading", { name: "Chores", level: 1 }),
    ).toBeVisible();
    await expect(page.getByText("No recurring chores yet")).toBeVisible();

    await page.getByRole("button", { name: "Add recurring chore" }).click();
    const dialog = page.getByRole("dialog", { name: "New Chore" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/chore name/i).fill("Take out trash");
    await dialog.getByRole("button", { name: "Weekly" }).click();
    // Nobody is preselected (a chore for "anyone" asks who did it when it is
    // completed); this flow is about Leo's chore.
    await dialog.getByRole("button", { name: "Leo" }).click();
    // Every new chore needs points; there is no default.
    await dialog.getByLabel("Points").fill("2");
    await dialog.getByRole("button", { name: "Save Chore" }).click();
    await expect(dialog).toBeHidden();

    // A phone shows one person at a time; Leo's weekly chore sits under
    // "This week" in his column, open while it is still to do.
    await page
      .getByRole("tablist", { name: "Whose chores" })
      .getByRole("tab", { name: /leo/i })
      .click();
    const leoColumn = page.getByRole("region", { name: "Leo's chores" });
    await expect(leoColumn).toBeVisible();
    await expect(
      leoColumn.getByRole("button", { name: "This week, 1 left" }),
    ).toHaveAttribute("aria-expanded", "true");

    const row = page
      .locator('[data-testid^="chore-row-"]')
      .filter({ hasText: "Take out trash" })
      .first();
    await expect(row).toBeVisible();

    await page
      .getByRole("button", { name: /mark take out trash complete/i })
      .click();
    await page.getByRole("button", { name: "Done (1)" }).click();
    await expect(row.getByTestId("chore-title")).toHaveClass(/line-through/);

    await page
      .getByRole("button", { name: /mark take out trash incomplete/i })
      .click();
    await expect(row.getByTestId("chore-title")).not.toHaveClass(
      /line-through/,
    );

    await page.getByRole("button", { name: /archive take out trash/i }).click();
    await expect(row).toBeHidden();
    await expect(page.getByText("No recurring chores yet")).toBeVisible();
  });

  test("completing a chore updates immediately and persists after reload", async ({
    page,
    request,
  }) => {
    const registration = await registerFamily(request, {
      familyName: "Optimistic Chore Family",
      members: [{ name: "Leo", color: "coral" }],
    });

    await seedBrowserAuth(page, registration);
    await page.reload();
    await waitForHydration(page);

    const nav = page.getByRole("navigation", { name: /primary/i });
    await nav.getByRole("button", { name: "Chores" }).click();
    await expect(
      page.getByRole("heading", { name: "Chores", level: 1 }),
    ).toBeVisible();

    // A daily routine lands in the default Today column, so no scope switch.
    await page.getByRole("button", { name: "Add recurring chore" }).click();
    const dialog = page.getByRole("dialog", { name: "New Chore" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/chore name/i).fill("Feed the cat");
    await dialog.getByRole("button", { name: "Daily" }).click();
    await dialog.getByRole("button", { name: "Leo" }).click();
    // Every new chore needs points; there is no default.
    await dialog.getByLabel("Points").fill("2");
    await dialog.getByRole("button", { name: "Save Chore" }).click();
    await expect(dialog).toBeHidden();

    const row = page
      .locator('[data-testid^="chore-row-"]')
      .filter({ hasText: "Feed the cat" })
      .first();
    await expect(row).toBeVisible();
    await expect(row.getByTestId("chore-title")).not.toHaveClass(
      /line-through/,
    );

    // Hold the completion response open: for the next ~2.5s the only thing that
    // can flip the row to "done" is the optimistic cache update, not the server.
    await page.route(
      "**/chores/templates/*/current-period-completion",
      async (route) => {
        if (route.request().method() === "PUT") {
          await new Promise((resolve) => setTimeout(resolve, 2500));
        }
        await route.continue();
      },
    );
    const completionPersisted = page.waitForResponse(
      (response) =>
        response.url().includes("current-period-completion") &&
        response.request().method() === "PUT",
    );

    await page
      .getByRole("button", { name: /mark feed the cat complete/i })
      .click();

    // Immediate acknowledgment: the chore moves into Done (1) well before the delayed
    // response. Without the optimistic update this assertion would time out.
    await expect(page.getByRole("button", { name: "Done (1)" })).toBeVisible({
      timeout: 1200,
    });
    await page.getByRole("button", { name: "Done (1)" }).click();
    await expect(row.getByTestId("chore-title")).toHaveClass(/line-through/);

    // Let the real request settle so the completion is persisted server-side.
    await completionPersisted;
    await page.unroute("**/chores/templates/*/current-period-completion");

    // Eventual persistence: a fresh load from the backend still shows it done.
    // Reload drops back to the default view, so re-open Chores before asserting.
    await page.reload();
    await waitForHydration(page);
    await page
      .getByRole("navigation", { name: /primary/i })
      .getByRole("button", { name: "Chores" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Chores", level: 1 }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Done (1)" }).click();
    const reloadedRow = page
      .locator('[data-testid^="chore-row-"]')
      .filter({ hasText: "Feed the cat" })
      .first();
    await expect(reloadedRow.getByTestId("chore-title")).toHaveClass(
      /line-through/,
    );
  });

  test("a long chore title stays inside the screen", async ({
    page,
    request,
  }) => {
    const registration = await registerFamily(request, {
      familyName: "Long Chore Family",
      members: [{ name: "Leo", color: "coral" }],
    });
    await createChoreTemplate(request, registration.token, {
      title: "Put every single toy back in the playroom before dinner",
      assignedToMemberIds: [registration.family.members[0].id],
      cadence: "DAILY",
      activeFrom: "2026-01-01",
      points: 1,
    });
    await seedBrowserAuth(page, registration);
    await page.reload();
    await waitForHydration(page);
    await page
      .getByRole("navigation", { name: /primary/i })
      .getByRole("button", { name: "Chores" })
      .click();

    const card = page.getByRole("region", { name: /'s chores$/ }).first();
    await expect(card.getByText("1 left today", { exact: true })).toBeVisible();
    const right = await card.evaluate((el) => el.getBoundingClientRect().right);
    expect(right).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  });
});
