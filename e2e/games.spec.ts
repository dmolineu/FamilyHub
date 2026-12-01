import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  getFamily,
  registerFamily,
  seedBrowserAuth,
} from "./helpers/api-helpers";
import { clearStorage, waitForHydration } from "./helpers/test-helpers";

/** Taps on touch devices, clicks elsewhere: games must work by touch alone. */
async function press(locator: Locator, isMobile: boolean) {
  if (isMobile) await locator.tap();
  else await locator.click();
}

async function openGames(page: Page, isMobile: boolean) {
  const nav = page.getByRole("navigation", { name: /primary|main/i });
  // On a phone, Games sits under More.
  if ((await nav.getByRole("button", { name: "Games" }).count()) === 0) {
    await press(nav.getByRole("button", { name: "More" }), isMobile);
  }
  await press(page.getByRole("button", { name: "Games" }).last(), isMobile);
  await expect(page.getByText("Who is playing?")).toBeVisible();
}

test.describe("Games", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await clearStorage(page);
  });

  test("a parent plays Mole Bop and the score lands on the family's board", async ({
    page,
    request,
    isMobile,
  }) => {
    const registration = await registerFamily(request, {
      familyName: "Games Family",
      members: [
        { name: "Mom", color: "coral" },
        { name: "Maya", color: "teal" },
      ],
    });
    await seedBrowserAuth(page, {
      ...registration,
      family: await getFamily(request, registration.token),
    });
    await page.reload();
    await waitForHydration(page);
    await openGames(page, isMobile);

    // Parents play free. (30, not 15: 15 minutes is not whole 2-minute blocks; see OPEN-ITEMS.)
    await press(
      page
        .getByRole("group", { name: "Who is playing?" })
        .getByRole("button", { name: /^Mom/ }),
      isMobile,
    );
    await press(
      page.getByRole("button", { name: "30 minutes, free" }),
      isMobile,
    );
    await press(page.getByRole("button", { name: /Mole Bop/ }), isMobile);
    const player = page.getByRole("dialog", {
      name: "Mom is playing Mole Bop",
    });
    await press(player.getByRole("button", { name: "Start" }), isMobile);

    // Every hole is a big enough target for a small finger.
    const holes = player.getByRole("button", { name: /^Hole/ });
    await expect(holes).toHaveCount(9);
    const box = await holes.first().boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);

    // Tap around the holes until a mole is bopped.
    await expect(async () => {
      const mole = player.getByRole("button", { name: /mole$/ }).first();
      await press(mole, isMobile);
      await expect(player.getByText(/^Score: [1-9]/)).toBeVisible({
        timeout: 500,
      });
    }).toPass({ timeout: 15_000 });

    // Leaving mid-round still saves the score so far.
    await press(player.getByRole("button", { name: "Change game" }), isMobile);
    await expect(page.getByRole("button", { name: /Mole Bop/ })).toContainText(
      /Top: you, [1-9]/,
    );

    await press(page.getByRole("button", { name: /Someone else/ }), isMobile);
    const board = page.getByRole("region", { name: "High scores" });
    await expect(board.getByRole("list", { name: "Mole Bop" })).toContainText(
      "Mom",
    );
  });
});
