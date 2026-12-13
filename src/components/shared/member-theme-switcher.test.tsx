import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember } from "@/lib/types";
import { useThemeStore } from "@/stores/theme-store";
import { server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { MemberThemeSwitcher } from "./member-theme-switcher";

setupMswServer();

const MOM: FamilyMember = { id: "mom", name: "Mom", color: "coral" };
const MAYA: FamilyMember = {
  id: "maya",
  name: "Maya",
  color: "teal",
  avatarUrl: "builtin:fox",
  theme: "builtin:midnight",
};

describe("MemberThemeSwitcher", () => {
  beforeEach(() => {
    localStorage.clear();
    useThemeStore.setState({
      mode: "single",
      selection: { kind: "builtin", id: "default" },
      appliedPacks: {},
      person: null,
    });
    seedFamilyStore({ members: [MOM, MAYA] });
  });

  it("offers each member's picture, big enough to tap", () => {
    renderWithUser(<MemberThemeSwitcher />);

    const maya = screen.getByRole("button", { name: "Show Maya's theme" });
    expect(maya.querySelector('svg[data-avatar-key="fox"]')).not.toBeNull();
    expect(maya).toHaveClass("h-11", "w-11");
    expect(
      screen.getByRole("button", { name: "Show Mom's theme" }),
    ).toBeInTheDocument();
  });

  it("shows the tapped member's theme on this screen and marks them", async () => {
    const { user } = renderWithUser(<MemberThemeSwitcher />);

    await user.click(screen.getByRole("button", { name: "Show Maya's theme" }));

    await waitFor(() =>
      expect(useThemeStore.getState().resolved.theme).toBe("midnight"),
    );
    expect(
      screen.getByRole("button", { name: "Show Maya's theme" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Show Mom's theme" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("goes back to the screen's own look for someone without a theme", async () => {
    const { user } = renderWithUser(<MemberThemeSwitcher />);
    await user.click(screen.getByRole("button", { name: "Show Maya's theme" }));
    await waitFor(() =>
      expect(useThemeStore.getState().person?.memberId).toBe("maya"),
    );

    await user.click(screen.getByRole("button", { name: "Show Mom's theme" }));

    await waitFor(() => expect(useThemeStore.getState().person).toBeNull());
    expect(useThemeStore.getState().resolved.theme).toBe("default");
  });

  it("puts the family button first, left of everyone's faces", () => {
    renderWithUser(<MemberThemeSwitcher />);

    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveAccessibleName("Show the family's theme");
    // As tall as a face's target, and wide enough for the pill inside it.
    expect(buttons[0]).toHaveClass("h-11", "w-20");
  });

  it("draws the family button from the members' own pictures", () => {
    renderWithUser(<MemberThemeSwitcher />);

    const family = screen.getByRole("button", {
      name: "Show the family's theme",
    });
    expect(family.querySelectorAll("[data-family-face]")).toHaveLength(2);
    expect(family.querySelector('svg[data-avatar-key="fox"]')).not.toBeNull();
  });

  it("shows every face in the family button, up to the six in the row", () => {
    const family = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: `m${i}`,
        name: `M${i}`,
        color: "green" as const,
      }));
    seedFamilyStore({ members: family(5) });
    const { unmount } = renderWithUser(<MemberThemeSwitcher />);
    expect(
      screen
        .getByRole("button", { name: "Show the family's theme" })
        .querySelectorAll("[data-family-face]"),
    ).toHaveLength(5);
    unmount();

    seedFamilyStore({ members: family(7) });
    renderWithUser(<MemberThemeSwitcher />);
    expect(
      screen
        .getByRole("button", { name: "Show the family's theme" })
        .querySelectorAll("[data-family-face]"),
    ).toHaveLength(6);
  });

  it("draws the family as an oval twice as wide as one face", () => {
    renderWithUser(<MemberThemeSwitcher />);

    const oval = screen
      .getByRole("button", { name: "Show the family's theme" })
      .querySelector("[data-family-oval]");
    expect(oval).toHaveClass("h-8", "w-16", "rounded-full");
  });

  it("keeps every face whole and inside the oval, however many there are", () => {
    seedFamilyStore({
      members: Array.from({ length: 6 }, (_, i) => ({
        id: `m${i}`,
        name: `M${i}`,
        color: "green" as const,
      })),
    });
    renderWithUser(<MemberThemeSwitcher />);

    const faces = screen
      .getByRole("button", { name: "Show the family's theme" })
      .querySelectorAll<HTMLElement>("[data-family-face]");
    // 6 faces of 20 px in the oval's 60 px inner width: each overlaps the last by 12.
    expect(faces[0].style.marginLeft).toBe("");
    for (const face of Array.from(faces).slice(1)) {
      expect(face.style.marginLeft).toBe("-12px");
    }
  });

  it("marks the family button while the screen's own look shows", () => {
    renderWithUser(<MemberThemeSwitcher />);

    expect(
      screen.getByRole("button", { name: "Show the family's theme" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Show Maya's theme" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("brings back the screen's own look and clears the person when tapped", async () => {
    const { user } = renderWithUser(<MemberThemeSwitcher />);
    await user.click(screen.getByRole("button", { name: "Show Maya's theme" }));
    await waitFor(() =>
      expect(useThemeStore.getState().person?.memberId).toBe("maya"),
    );
    expect(
      screen.getByRole("button", { name: "Show the family's theme" }),
    ).toHaveAttribute("aria-pressed", "false");

    await user.click(
      screen.getByRole("button", { name: "Show the family's theme" }),
    );

    expect(useThemeStore.getState().person).toBeNull();
    expect(useThemeStore.getState().resolved.theme).toBe("default");
    expect(
      screen.getByRole("button", { name: "Show the family's theme" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Show Maya's theme" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  describe("notification badge on each face", () => {
    const alert = (kind: string, count: number, memberId: string | null) => ({
      id: `${kind}-${memberId ?? "all"}`,
      kind,
      severity: "info",
      audience: "EVERYONE",
      title: kind,
      detail: "",
      count,
      action: "NAVIGATE_HOME",
      memberId,
    });

    /** Answers /alerts?memberId=… with that person's own alert list. */
    function alertsByMember(byMember: Record<string, unknown[]>) {
      server.use(
        http.get("*/api/alerts", ({ request }) => {
          const id = new URL(request.url).searchParams.get("memberId");
          const alerts = (id && byMember[id]) || [];
          return HttpResponse.json({
            data: {
              alerts,
              memberProgress: [],
              totalCount: alerts.length,
              parentAttentionCount: 0,
              overflowAttentionCount: 0,
            },
          });
        }),
      );
    }

    beforeEach(() => {
      seedFamilyStore({
        members: [
          { ...MOM, role: "PARENT" },
          { ...MAYA, role: "KID" },
        ],
      });
    });

    it("adds each chore left to the person's other alerts", async () => {
      alertsByMember({
        maya: [
          alert("REMAINING_CHORES", 3, "maya"),
          alert("LEAVING_SOON", 1, "maya"),
          alert("WALL_MESSAGES", 2, null),
        ],
      });
      renderWithUser(<MemberThemeSwitcher />);

      const pip = await screen.findByTestId("avatar-alerts-pip-maya");
      expect(pip).toHaveTextContent("5");
      expect(
        screen.getByRole("button", { name: "Show Maya's theme" }),
      ).toHaveAttribute("title", "Maya (5 notifications)");
    });

    it("counts a parent's alerts too", async () => {
      alertsByMember({
        mom: [
          alert("PENDING_APPROVALS", 4, null),
          alert("WALL_MESSAGES", 1, null),
        ],
      });
      renderWithUser(<MemberThemeSwitcher />);

      expect(
        await screen.findByTestId("avatar-alerts-pip-mom"),
      ).toHaveTextContent("2");
    });

    it("shows no badge for someone with nothing to see", async () => {
      alertsByMember({ maya: [alert("WALL_MESSAGES", 1, null)] });
      renderWithUser(<MemberThemeSwitcher />);

      await screen.findByTestId("avatar-alerts-pip-maya");
      expect(screen.queryByTestId("avatar-alerts-pip-mom")).toBeNull();
    });

    it("caps the badge at 9+", async () => {
      alertsByMember({
        maya: [
          alert("REMAINING_CHORES", 9, "maya"),
          alert("LEAVING_SOON", 1, "maya"),
        ],
      });
      renderWithUser(<MemberThemeSwitcher />);

      expect(
        await screen.findByTestId("avatar-alerts-pip-maya"),
      ).toHaveTextContent("9+");
    });
  });
});
