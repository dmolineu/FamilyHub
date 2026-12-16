import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "@/stores";
import { render, renderWithUser, screen } from "@/test/test-utils";
import { MobileBottomNav } from "./mobile-bottom-nav";

describe("MobileBottomNav", () => {
  beforeEach(() => {
    useAppStore.setState({ activeModule: null });
  });

  it("shows four primary tabs plus More, with Photos not in the bar", () => {
    render(<MobileBottomNav />);
    const nav = screen.getByRole("navigation", { name: /primary/i });
    expect(nav).toBeInTheDocument();

    for (const label of ["Home", "Calendar", "Lists", "Chores", "More"]) {
      expect(
        screen.getByRole("button", { name: new RegExp(`^${label}$`, "i") }),
      ).toBeInTheDocument();
    }
    // Overflow modules are not in the bar.
    expect(
      screen.queryByRole("button", { name: /^meals$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^photos$/i }),
    ).not.toBeInTheDocument();
  });

  it("opens the More sheet and switches to an overflow module", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));

    const meals = await screen.findByRole("button", { name: /^meals$/i });
    await user.click(meals);

    expect(useAppStore.getState().activeModule).toBe("meals");
    // sheet closes
    expect(
      screen.queryByRole("button", { name: /^recipes$/i }),
    ).not.toBeInTheDocument();
  });

  it("marks the bottom nav inert while the More sheet is open", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    const nav = screen.getByRole("navigation", { name: /primary/i });
    expect(nav).not.toHaveAttribute("inert");

    await user.click(screen.getByRole("button", { name: /^more$/i }));
    expect(nav).toHaveAttribute("inert");

    await user.click(screen.getByRole("button", { name: /^meals$/i }));
    expect(nav).not.toHaveAttribute("inert");
  });

  it("returns focus to the More trigger when the sheet closes", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    const more = screen.getByRole("button", { name: /^more$/i });

    await user.click(more);
    expect(screen.getByRole("dialog", { name: /^more$/i })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /^meals$/i }));
    expect(more).toHaveFocus();
  });

  it("marks More active when an overflow module is active", () => {
    useAppStore.setState({ activeModule: "recipes" });
    render(<MobileBottomNav />);
    expect(screen.getByRole("button", { name: /^more$/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("gives nav tabs press feedback", () => {
    render(<MobileBottomNav />);
    expect(
      screen.getByRole("button", { name: /^calendar$/i }).className,
    ).toContain("active:scale-[0.97]");
  });

  it("has no Recipes in the More sheet: Recipes lives inside Meals (user, 2026-12-13)", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));

    await screen.findByRole("button", { name: /^meals$/i });
    expect(
      screen.queryByRole("button", { name: /^recipes$/i }),
    ).not.toBeInTheDocument();
  });

  it("marks Meals current in the More sheet while the Recipes view shows", async () => {
    useAppStore.setState({ activeModule: "recipes" });
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));

    expect(
      await screen.findByRole("button", { name: /^meals$/i }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("keeps Games in the More sheet on phones", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));
    await user.click(await screen.findByRole("button", { name: /^games$/i }));
    expect(useAppStore.getState().activeModule).toBe("games");
  });

  it("offers Sports in the More sheet on phones, right after Games", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));
    const sports = await screen.findByRole("button", { name: /^sports$/i });
    const games = screen.getByRole("button", { name: /^games$/i });
    expect(games.compareDocumentPosition(sports)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await user.click(sports);
    expect(useAppStore.getState().activeModule).toBe("sports");
  });

  it("offers Learn in the More sheet on phones, before Games (user, 2026-12-13)", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));
    const learn = await screen.findByRole("button", { name: /^learn$/i });
    const games = screen.getByRole("button", { name: /^games$/i });
    expect(learn.compareDocumentPosition(games)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await user.click(learn);
    expect(useAppStore.getState().activeModule).toBe("learn");
  });

  it("offers Photos in the More sheet on phones, right after Sports (user, 2026-12-16)", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));
    const photos = await screen.findByRole("button", { name: /^photos$/i });
    expect(photos.previousElementSibling).toBe(
      screen.getByRole("button", { name: /^sports$/i }),
    );
    await user.click(photos);
    expect(useAppStore.getState().activeModule).toBe("photos");
  });

  it("offers Weather in the More sheet on phones", async () => {
    const { user } = renderWithUser(<MobileBottomNav />);
    await user.click(screen.getByRole("button", { name: /^more$/i }));
    await user.click(await screen.findByRole("button", { name: /^weather$/i }));
    expect(useAppStore.getState().activeModule).toBe("weather");
  });
});
