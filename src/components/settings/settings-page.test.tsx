import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FamilyMember } from "@/lib/types";
import { useAppStore } from "@/stores";
import { setupMswServer } from "@/test/mocks/server";
import {
  render,
  renderWithUser,
  screen,
  seedFamilyStore,
  within,
} from "@/test/test-utils";
import { SettingsPage } from "./settings-page";

// Sections nested inside switch on useIsMobile; default to desktop.
vi.mock("@/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks")>();
  return { ...actual, useIsMobile: () => false };
});

setupMswServer();

const ALICE: FamilyMember = { id: "member-1", name: "Alice", color: "coral" };

const noop = () => {};

const TABS = [
  "Family",
  "Home page",
  "This screen",
  "Alerts",
  "Weather",
  "Photos",
  "Accounts",
  "Backup",
];

beforeEach(() => {
  seedFamilyStore({ name: "Test Family", members: [ALICE] });
});

describe("SettingsPage", () => {
  it("is one Settings page with its sections listed, opening on Family", () => {
    render(<SettingsPage onClose={noop} />);

    expect(
      screen.getByRole("region", { name: "Settings" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getAllByRole("tab").map((tab) => tab.textContent?.trim()),
    ).toEqual(TABS);
    expect(screen.getByRole("tab", { name: "Family" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("names itself on a large screen, where the app header shows the family name", () => {
    render(<SettingsPage onClose={noop} />);

    expect(
      screen.getByRole("heading", { name: "Settings", level: 2 }),
    ).toBeInTheDocument();
  });

  it.each([
    [
      "Family",
      ["Family Name", "Family Timezone", "Family Members", "Character packs"],
    ],
    ["Home page", ["Home strip tiles"]],
    ["This screen", ["Display", "Screensaver", "Appearance"]],
    [
      "Alerts",
      [
        "Who uses this device?",
        "Push notifications on this device",
        "Per-person alert channels",
      ],
    ],
    ["Weather", ["Weather"]],
    ["Photos", ["Photo storage", "Photos from a folder"]],
    ["Accounts", ["Family inbox", "Sign-in password"]],
    ["Backup", ["Backup", "Reset this family"]],
  ])("keeps the %s tab's sections together", async (tab, headings) => {
    const { user } = renderWithUser(<SettingsPage onClose={noop} />);

    await user.click(screen.getByRole("tab", { name: tab }));

    // Only the chosen tab's panel shows.
    const panels = screen.getAllByRole("tabpanel");
    expect(panels).toHaveLength(1);
    const panel = screen.getByRole("tabpanel", { name: tab });
    for (const heading of headings) {
      expect(
        await within(panel).findByRole("heading", { name: heading }),
      ).toBeInTheDocument();
    }
  });

  it("asks for a parent's PIN once for every tab", async () => {
    seedFamilyStore({
      name: "Test Family",
      members: [{ ...ALICE, role: "PARENT", hasPin: true }],
    });
    const { user } = renderWithUser(<SettingsPage onClose={noop} />);

    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Alice", exact: true }),
    );
    for (const digit of "2468") {
      await user.click(
        screen.getByRole("button", { name: digit, exact: true }),
      );
    }

    await user.click(await screen.findByRole("tab", { name: "This screen" }));
    expect(
      screen.getByRole("heading", { name: "Display" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Backup" }));
    expect(
      screen.getByRole("button", { name: "Download backup" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unlock" })).toBeNull();
  });

  it("keeps a half-typed weather location across tabs and asks before closing", async () => {
    const onClose = vi.fn();
    const { user } = renderWithUser(<SettingsPage onClose={onClose} />);

    await user.click(screen.getByRole("tab", { name: "Weather" }));
    await user.type(screen.getByLabelText("Weather location"), "San Diego");
    await user.click(screen.getByRole("tab", { name: "Family" }));
    await user.click(screen.getByRole("tab", { name: "Weather" }));
    expect(screen.getByLabelText("Weather location")).toHaveValue("San Diego");

    await user.click(screen.getByRole("tab", { name: "Backup" }));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(
      await screen.findByRole("dialog", { name: "Discard unsaved changes?" }),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("sends people to the Sports page, where teams moved (user, 2026-12-13)", async () => {
    useAppStore.setState({ activeModule: "settings" });
    const { user } = renderWithUser(<SettingsPage onClose={noop} />);

    await user.click(screen.getByRole("tab", { name: "Weather" }));
    expect(screen.queryByRole("heading", { name: "Teams" })).toBeNull();
    await user.click(
      screen.getByRole("button", { name: /teams moved to sports/i }),
    );

    expect(useAppStore.getState().activeModule).toBe("sports");
  });

  it("moves between tabs with the arrow keys", async () => {
    const { user } = renderWithUser(<SettingsPage onClose={noop} />);

    await user.click(screen.getByRole("tab", { name: "Family" }));
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("tab", { name: "Home page" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Home page" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(screen.getByRole("tab", { name: "Backup" })).toHaveFocus();
  });

  it("opens on Family again the next time", async () => {
    const { user, unmount } = renderWithUser(<SettingsPage onClose={noop} />);
    await user.click(screen.getByRole("tab", { name: "Backup" }));

    unmount();
    renderWithUser(<SettingsPage onClose={noop} />);

    expect(await screen.findByRole("tab", { name: "Family" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("opens at the section asked for", () => {
    render(<SettingsPage initialTab="notifications" onClose={noop} />);
    expect(screen.getByRole("tab", { name: "Alerts" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("asks before another page takes over while a change is half typed", async () => {
    useAppStore.setState({ activeModule: "settings" });
    const { user } = renderWithUser(<SettingsPage onClose={noop} />);

    await user.click(screen.getByRole("tab", { name: "Weather" }));
    await user.type(screen.getByLabelText("Weather location"), "San Diego");
    useAppStore.getState().setActiveModule("calendar");

    expect(
      await screen.findByRole("dialog", { name: "Discard unsaved changes?" }),
    ).toBeInTheDocument();
    expect(useAppStore.getState().activeModule).toBe("settings");
  });
});
