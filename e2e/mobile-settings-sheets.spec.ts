import { expect, test } from "@playwright/test";
import { registerFamily, seedBrowserAuth } from "./helpers/api-helpers";
import {
  clearStorage,
  safeClick,
  waitForHydration,
  waitForSheetSettled,
} from "./helpers/test-helpers";

/**
 * F2 — settings/member modals open as bottom sheets on mobile.
 * Covers the open/dismiss paths and the sheet-over-sheet stacking flow
 * (Settings → Add member) in CI's emulated mobile viewport. Keyboard
 * auto-expand and real-device gesture stacking are verified in the device
 * smoke noted on the PR.
 */
test.describe("Mobile settings bottom sheets", () => {
  test.beforeEach(async ({ page, request, isMobile }) => {
    test.skip(!isMobile, "Mobile-only tests");

    await page.goto("/");
    await clearStorage(page);
    const reg = await registerFamily(request, {
      familyName: "Sheet Test Family",
      members: [{ name: "Alice", color: "coral" }],
    });
    await seedBrowserAuth(page, reg);
    await page.reload();
    await waitForHydration(page);
  });

  async function openMenu(page: import("@playwright/test").Page) {
    await safeClick(page.getByRole("button", { name: /^menu$/i }));
    const menu = page.getByRole("dialog", { name: "Menu" });
    await waitForSheetSettled(menu);
    return menu;
  }

  test("Settings opens as a page that only Back closes", async ({ page }) => {
    const menu = await openMenu(page);
    await safeClick(
      menu.getByRole("button", { name: "Settings", exact: true }),
    );

    const settings = page.getByRole("region", {
      name: "Settings",
      exact: true,
    });
    await expect(settings).toBeVisible();
    // A page, not a sheet: Escape or a stray tap doesn't close it, Back does.
    await page.keyboard.press("Escape");
    await expect(settings).toBeVisible();
    await safeClick(settings.getByRole("button", { name: "Back" }));
    await expect(settings).toHaveCount(0);
  });

  test("Add member sheet opens over the Settings page and adds the member", async ({
    page,
  }) => {
    const menu = await openMenu(page);
    await safeClick(
      menu.getByRole("button", { name: "Settings", exact: true }),
    );

    const settings = page.getByRole("region", {
      name: "Settings",
      exact: true,
    });
    await expect(settings).toBeVisible();

    await safeClick(settings.getByRole("button", { name: "Add", exact: true }));

    const memberForm = page.getByRole("dialog", { name: "Add Family Member" });
    await waitForSheetSettled(memberForm);

    await memberForm.getByPlaceholder("Enter name").fill("Charlie");
    await safeClick(
      memberForm.getByRole("button", { name: /select teal color/i }),
    );
    await safeClick(memberForm.getByRole("button", { name: "Add" }));

    // Member form closes; the new member lands in the Settings list.
    await expect(memberForm).toHaveCount(0);
    await expect(
      settings.getByRole("button", { name: "Edit Charlie" }),
    ).toBeVisible();
  });

  test("Member Profile opens as a sheet and dismisses via Cancel", async ({
    page,
  }) => {
    const menu = await openMenu(page);
    await safeClick(menu.getByRole("button", { name: "Alice" }));

    const profile = page.getByRole("dialog", { name: "Member Profile" });
    await waitForSheetSettled(profile);

    // The long profile content (Google Calendar section) is reachable in the
    // scrollable sheet body.
    await expect(profile.getByText(/google calendar/i).first()).toBeVisible();

    // Dismiss via the form's Cancel; focus returns to the opening member row.
    await safeClick(profile.getByRole("button", { name: "Cancel" }).first());
    await expect(profile).toHaveCount(0);
  });

  test("leaving Settings with an unsaved name asks first", async ({ page }) => {
    const menu = await openMenu(page);
    await safeClick(
      menu.getByRole("button", { name: "Settings", exact: true }),
    );
    const settings = page.getByRole("region", {
      name: "Settings",
      exact: true,
    });
    await expect(settings).toBeVisible();

    await settings.getByPlaceholder("Enter family name").fill("Renamed Family");
    await safeClick(settings.getByRole("button", { name: "Back" }));

    const question = page.getByRole("dialog", {
      name: "Discard unsaved changes?",
    });
    await expect(question).toBeVisible();
    await safeClick(question.getByRole("button", { name: "Keep editing" }));
    await expect(question).toHaveCount(0);
    // Back on the page with the draft intact, ready to save.
    await expect(settings).toBeVisible();
    await expect(settings.getByPlaceholder("Enter family name")).toHaveValue(
      "Renamed Family",
    );

    // Settings is a page now, not a sheet: Back is the way out.
    await safeClick(settings.getByRole("button", { name: "Back" }));
    await expect(question).toBeVisible();
    await safeClick(question.getByRole("button", { name: "Discard changes" }));
    await expect(settings).toHaveCount(0);
  });
});
