import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  getFamily,
  registerFamily,
  seedBrowserAuth,
  setMemberPin,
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

/** A parent's own game asks for that parent's PIN every time; the pad sends it at 4 digits. */
async function enterPin(page: Page, pin: string, isMobile: boolean) {
  for (const digit of pin) {
    await press(
      page.getByRole("button", { name: digit, exact: true }),
      isMobile,
    );
  }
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
    const [mom] = registration.family.members;
    await setMemberPin(request, registration.token, mom.id, "2468");
    await seedBrowserAuth(page, {
      ...registration,
      family: await getFamily(request, registration.token),
    });
    await page.reload();
    await waitForHydration(page);
    await openGames(page, isMobile);

    // Parents play free, any length (15 is not whole 2-minute blocks; kids only buy those),
    // after their own PIN.
    await press(
      page
        .getByRole("group", { name: "Who is playing?" })
        .getByRole("button", { name: /^Mom/ }),
      isMobile,
    );
    await press(
      page.getByRole("button", { name: "15 minutes, free" }),
      isMobile,
    );
    await enterPin(page, "2468", isMobile);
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

  test("every game fits on the screen without scrolling", async ({
    page,
    request,
    isMobile,
  }) => {
    // Opens every game twice (wall size, then laptop size): WebKit on CI ran past the
    // 60 s default once the parent's PIN step was added (2026-12-10).
    test.slow();
    const registration = await registerFamily(request, {
      familyName: "Fit Family",
      members: [
        { name: "Mom", color: "coral" },
        { name: "Maya", color: "teal" },
      ],
    });
    const [mom] = registration.family.members;
    await setMemberPin(request, registration.token, mom.id, "2468");
    await seedBrowserAuth(page, {
      ...registration,
      family: await getFamily(request, registration.token),
    });

    if (!isMobile) {
      await page.setViewportSize({ width: 2560, height: 1440 });
      await page.goto("/?display=wall");
    } else {
      await page.reload();
    }
    await waitForHydration(page);
    await openGames(page, isMobile);

    await press(
      page
        .getByRole("group", { name: "Who is playing?" })
        .getByRole("button", { name: /^Mom/ }),
      isMobile,
    );
    // An hour is the longest session since 2026-12-14 ("No time limit" is gone).
    await press(
      page.getByRole("button", { name: "60 minutes, free" }),
      isMobile,
    );
    await enterPin(page, "2468", isMobile);

    const checkFitsViewport = async (locator: Locator, label: string) => {
      const viewport = page.viewportSize();
      expect(viewport, label).not.toBeNull();
      const box = await locator.boundingBox();
      expect(box, `${label} bounding box`).not.toBeNull();
      if (!box || !viewport) return;
      expect(box.x, `${label} left`).toBeGreaterThanOrEqual(0);
      expect(box.y, `${label} top`).toBeGreaterThanOrEqual(0);
      expect(
        box.x + box.width,
        `${label} right <= ${viewport.width}`,
      ).toBeLessThanOrEqual(viewport.width + 1);
      expect(
        box.y + box.height,
        `${label} bottom <= ${viewport.height}`,
      ).toBeLessThanOrEqual(viewport.height + 1);
    };

    const games: Array<{
      name: string;
      enter?: string;
      target: (player: Locator) => Locator;
    }> = [
      {
        name: "Trivia Trio",
        enter: "Start",
        target: (player) =>
          player
            .getByRole("group", { name: "Answers" })
            .getByRole("button")
            .last(),
      },
      {
        name: "Memory Match",
        target: (player) => player.getByRole("button", { name: /^Card 16,/ }),
      },
      {
        name: "Slide & Merge",
        target: (player) => player.getByRole("button", { name: "Slide down" }),
      },
      {
        name: "Four in a Row",
        enter: "Play the hub",
        target: (player) => player.getByRole("img").last(),
      },
      {
        name: "Bubble Pop",
        enter: "Start",
        target: (player) => player.getByText(/^Score:/),
      },
      {
        name: "Mole Bop",
        enter: "Start",
        target: (player) => player.getByRole("button", { name: /^Hole 9/ }),
      },
      {
        name: "Fruit Chop",
        enter: "Start",
        target: (player) => player.getByLabel("Fruit Chop play area"),
      },
      {
        name: "Brick Breaker",
        enter: "Start",
        target: (player) => player.getByLabel("Brick Breaker play area"),
      },
      {
        name: "Air Hockey",
        enter: "Play the hub",
        target: (player) => player.getByLabel("Air Hockey table"),
      },
      {
        name: "Tag-Team Dash",
        enter: "Start",
        target: (player) => player.getByLabel("Tag-Team Dash play area"),
      },
      {
        name: "Treasure Drop",
        enter: "Start",
        target: (player) => player.getByLabel("Treasure Drop play area"),
      },
    ];

    const runAllGames = async () => {
      for (const game of games) {
        await press(
          page.getByRole("button", { name: new RegExp(game.name) }),
          isMobile,
        );
        const player = page.getByRole("dialog", {
          name: `Mom is playing ${game.name}`,
        });
        await expect(player).toBeVisible();
        if (game.enter) {
          await press(
            player.getByRole("button", { name: game.enter, exact: true }),
            isMobile,
          );
        }
        await expect(game.target(player)).toBeVisible();

        const main = player.getByRole("main");
        const metrics = await main.evaluate((el) => ({
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        }));
        expect(
          metrics.scrollHeight,
          `${game.name} vertical overflow`,
        ).toBeLessThanOrEqual(metrics.clientHeight);
        expect(
          metrics.scrollWidth,
          `${game.name} horizontal overflow`,
        ).toBeLessThanOrEqual(metrics.clientWidth);

        // A canvas game can re-render just after it shows, leaving no box for a moment
        // (WebKit, Brick Breaker, 2026-12-10): measure again until it settles.
        await expect(async () => {
          await checkFitsViewport(game.target(player), game.name);
        }).toPass({ timeout: 5_000 });
        await press(
          player.getByRole("button", { name: "Change game" }),
          isMobile,
        );
      }
    };

    await runAllGames();

    if (!isMobile) {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto("/?display=standard");
      await waitForHydration(page);
      await openGames(page, isMobile);
      await press(
        page
          .getByRole("group", { name: "Who is playing?" })
          .getByRole("button", { name: /^Mom/ }),
        isMobile,
      );
      await runAllGames();
    }
  });
});
