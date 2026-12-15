import { expect, type Page, test } from "@playwright/test";
import {
  completeCurrentChore,
  createChoreTemplate,
  getChoresBoard,
  getFamily,
  registerFamily,
  seedBrowserAuth,
  setMemberPin,
  setMemberRole,
} from "./helpers/api-helpers";
import {
  clearStorage,
  waitForDialogReady,
  waitForHydration,
} from "./helpers/test-helpers";

async function tapPin(page: Page, pin: string) {
  for (const digit of pin) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
}

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await expect(settings).toBeVisible();
  return settings;
}

test("a parent's own phone asks for the PIN once, then only for system changes", async ({
  page,
  request,
  isMobile,
}) => {
  test.skip(!isMobile, "A phone's flow");
  await page.goto("/");
  await clearStorage(page);
  const registration = await registerFamily(request, {
    familyName: "Phone Family",
    members: [
      { name: "Mom", color: "coral" },
      { name: "Maya", color: "teal" },
    ],
  });
  const [mom, maya] = registration.family.members;
  const { token } = registration;
  await setMemberRole(request, token, maya.id, "KID");
  await setMemberPin(request, token, mom.id, "2468");
  const board = await getChoresBoard(request, token);
  const chore = await createChoreTemplate(request, token, {
    title: "Feed the cat",
    assignedToMemberIds: [maya.id],
    cadence: "DAILY",
    activeFrom: board.today.periodStartDate,
    points: 5,
  });
  await completeCurrentChore(request, token, chore.id, {
    scope: "TODAY",
    periodStartDate: board.today.periodStartDate,
  });
  await seedBrowserAuth(page, {
    ...registration,
    family: await getFamily(request, token),
  });
  await page.reload();
  await waitForHydration(page);

  // The one PIN: it opens Settings, where Mom says this is her phone.
  let settings = await openSettings(page);
  await settings.getByRole("button", { name: "Mom" }).click();
  await tapPin(page, "2468");
  await settings.getByRole("tab", { name: "Alerts" }).click();
  await settings.getByRole("button", { name: "Mom", exact: true }).click();
  await expect(
    settings.getByText(/This phone doesn't ask for your PIN/),
  ).toBeVisible();

  // A fresh start of the app forgets every unlock, but not whose phone it is.
  await page.goto("/?alerts=approvals");
  const approvals = page.getByRole("dialog", { name: "Approvals" });
  await approvals
    .getByRole("list", { name: "Waiting for a parent" })
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  await expect(approvals.getByRole("status")).toHaveText(
    "Approved Feed the cat for Maya.",
  );
  await page.keyboard.press("Escape");
  await expect(approvals).toBeHidden();

  // Adding a person is a system change: the PIN is asked for, then it goes on.
  settings = await openSettings(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await waitForDialogReady(page);
  await page.getByPlaceholder("Enter name").fill("Leo");
  await page.getByRole("button", { name: /select green color/i }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const prompt = page.getByRole("dialog", { name: "Your PIN, please" });
  await expect(prompt).toBeVisible();
  expect((await getFamily(request, token)).members).toHaveLength(2);
  await tapPin(page, "2468");
  await expect(prompt).toBeHidden();
  await expect(settings.getByText("Leo")).toBeVisible();

  // Lock holds through a restart, until the PIN is typed again.
  await settings.getByRole("button", { name: "Lock" }).click();
  await page.goto("/?alerts=approvals");
  await expect(approvals.getByText("Who is approving?")).toBeVisible();
});
