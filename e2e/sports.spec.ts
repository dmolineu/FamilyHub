import { expect, type Locator, type Page, test } from "@playwright/test";
import { registerFamily, seedBrowserAuth } from "./helpers/api-helpers";
import { clearStorage, waitForHydration } from "./helpers/test-helpers";

/**
 * The followed-teams screens with the sports API answered in the page: the server's
 * side (MLB's feed, syncing, polling) has its own integration tests, and this spec
 * must not depend on a live MLB game or MLB's servers.
 */

async function press(locator: Locator, isMobile: boolean) {
  if (isMobile) await locator.tap();
  else await locator.click();
}

const PADRES = {
  id: "135",
  name: "San Diego Padres",
  shortName: "Padres",
  abbreviation: "SD",
  logoUrl: null,
};

function liveGame(hideScores: boolean) {
  return {
    id: "game-1",
    providerGameId: "900004",
    league: "MLB",
    startAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    timeTbd: false,
    home: {
      teamId: "135",
      name: "San Diego Padres",
      abbreviation: "SD",
      score: 2,
      logoUrl: null,
    },
    away: {
      teamId: "119",
      name: "Los Angeles Dodgers",
      abbreviation: "LAD",
      score: 1,
      logoUrl: null,
    },
    venue: "Petco Park",
    broadcasts: ["Padres.TV"],
    state: "LIVE",
    detail: "Top 5th",
    followedTeamIds: ["followed-135"],
    color: null,
    memberIds: [],
    hideScores,
    clock: null,
    situation: ["1 out", "Runner on 1st"],
    finalAt: null,
    updatedAt: new Date().toISOString(),
  };
}

function padresFollowed(hideScores: boolean) {
  return {
    id: "followed-135",
    league: "MLB",
    providerTeamId: "135",
    name: PADRES.name,
    shortName: PADRES.shortName,
    abbreviation: PADRES.abbreviation,
    logoUrl: null,
    color: null,
    showOnCalendar: true,
    hideScores,
    memberIds: [],
  };
}

async function answerSports(
  page: Page,
  options: { hideScores: boolean; followedAtStart?: boolean },
) {
  const followed: Record<string, unknown>[] = options.followedAtStart
    ? [padresFollowed(options.hideScores)]
    : [];
  const json = (data: unknown) => ({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ data, message: "" }),
  });
  await page.route("**/api/sports/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/sports/, "");
    if (path === "/leagues") {
      return route.fulfill(
        json([
          { league: "NFL", name: "NFL", available: false, liveScores: false },
          { league: "MLB", name: "MLB", available: true, liveScores: true },
          {
            league: "COLLEGE_FOOTBALL",
            name: "College football",
            available: false,
            liveScores: false,
          },
          {
            league: "MENS_COLLEGE_BASKETBALL",
            name: "Men's college basketball",
            available: false,
            liveScores: false,
          },
          { league: "NBA", name: "NBA", available: false, liveScores: false },
        ]),
      );
    }
    if (path.startsWith("/leagues/MLB/teams")) {
      const query = (url.searchParams.get("query") ?? "").toLowerCase();
      return route.fulfill(
        json([PADRES].filter((t) => t.name.toLowerCase().includes(query))),
      );
    }
    if (path === "/teams" && request.method() === "POST") {
      const team = padresFollowed(options.hideScores);
      followed.push(team);
      return route.fulfill({ ...json(team), status: 201 });
    }
    if (path === "/teams") return route.fulfill(json(followed));
    if (path === "/teams/followed-135/games") {
      return route.fulfill(
        json(followed.length > 0 ? [liveGame(options.hideScores)] : []),
      );
    }
    if (path.startsWith("/teams/") && request.method() === "PATCH") {
      const body = request.postDataJSON() as Record<string, unknown>;
      Object.assign(followed[0], body);
      return route.fulfill(json(followed[0]));
    }
    // Live once a team is followed, as the server lists only followed teams' games.
    if (path === "/live") {
      return route.fulfill(
        json(followed.length > 0 ? [liveGame(options.hideScores)] : []),
      );
    }
    if (path.endsWith("/summary")) {
      return route.fulfill(
        json({
          gameId: "game-1",
          detail: "Top 5th",
          lines: [
            { abbreviation: "LAD", stats: [{ label: "R", value: "1" }] },
            { abbreviation: "SD", stats: [{ label: "R", value: "2" }] },
          ],
          situation: ["2-1, 1 out", "At bat: Eve Slugger"],
          leaders: [
            { label: "Batting", name: "Eve Slugger", line: "2-3 | HR" },
          ],
        }),
      );
    }
    if (path === "/games") return route.fulfill(json([]));
    return route.fulfill({ status: 404, body: "{}" });
  });
}

/** Opens the Sports page: on the rail below Games, or under More on a phone. */
async function openSports(page: Page, isMobile: boolean) {
  const nav = page.getByRole("navigation").first();
  if ((await nav.getByRole("button", { name: "Sports" }).count()) === 0) {
    await press(page.getByRole("button", { name: "More" }), isMobile);
  }
  await press(page.getByRole("button", { name: "Sports" }).last(), isMobile);
}

test.describe("Followed teams", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await clearStorage(page);
  });

  test("a parent follows a team on the Sports page and its live game shows in the overlay", async ({
    page,
    request,
    isMobile,
  }) => {
    await answerSports(page, { hideScores: false });
    const registration = await registerFamily(request, {
      familyName: "Sports Family",
      members: [{ name: "Dad", color: "coral" }],
    });
    await seedBrowserAuth(page, registration);
    await page.reload();
    await waitForHydration(page);

    await openSports(page, isMobile);
    await press(page.getByRole("button", { name: "Manage teams" }), isMobile);
    // No parent has a PIN yet, so the lock lets them straight in.
    const manage = page.getByRole("dialog", { name: "Manage teams" });
    await press(
      manage.getByRole("button", { name: "Follow a team" }),
      isMobile,
    );
    await manage.getByLabel("Search MLB teams").fill("pad");
    await press(
      manage.getByRole("button", { name: "Follow San Diego Padres" }),
      isMobile,
    );
    const followed = manage.getByRole("listitem", { name: "San Diego Padres" });
    await expect(followed).toBeVisible();
    await press(
      followed.getByRole("button", { name: "Dad is a fan" }),
      isMobile,
    );
    await expect(
      followed.getByRole("button", { name: "Dad is a fan" }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(manage).toBeHidden();

    // The live game, in the corner of every screen.
    const card = page.getByRole("region", {
      name: "Live: Los Angeles Dodgers 1, San Diego Padres 2, Top 5th",
    });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Runner on 1st");

    // The team's view on the Sports page has the game's details.
    await press(
      page.getByRole("button", { name: "Open San Diego Padres" }),
      isMobile,
    );
    await expect(page.getByText("At bat: Eve Slugger")).toBeVisible();
    await expect(page.getByText("2-3 | HR")).toBeVisible();

    // Its X hides the game on this device.
    await press(card.getByRole("button", { name: /^Close / }), isMobile);
    await expect(card).toBeHidden();
  });

  test("a hidden score stays hidden until someone taps to reveal it", async ({
    page,
    request,
    isMobile,
  }) => {
    await answerSports(page, { hideScores: true, followedAtStart: true });
    const registration = await registerFamily(request, {
      familyName: "Spoiler Family",
      members: [{ name: "Dad", color: "coral" }],
    });
    await seedBrowserAuth(page, registration);
    await page.reload();
    await waitForHydration(page);

    // The overlay says a game is on, without its score.
    const card = page.getByRole("region", {
      name: "Live: Los Angeles Dodgers at San Diego Padres, score hidden, Top 5th",
    });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Score hidden");

    await openSports(page, isMobile);
    const team = page.getByRole("article", { name: "San Diego Padres" });
    await expect(team.getByLabel("Live score")).toHaveCount(0);
    await press(team.getByRole("button", { name: "Score hidden" }), isMobile);
    await expect(team.getByLabel("Live score")).toHaveText("2–1");
  });
});
