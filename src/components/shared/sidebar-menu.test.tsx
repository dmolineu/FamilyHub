import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGENT_URL } from "@/lib/games-agent";
import { useAppStore } from "@/stores";
import { useDisplayStore } from "@/stores/display-store";
import { useThemeStore } from "@/stores/theme-store";
import { server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { SidebarMenu } from "./sidebar-menu";

// The profile's PIN is checked by the (mock) server.
setupMswServer();

const logoutSpy = vi.fn();
vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return { ...actual, useLogout: () => logoutSpy };
});

describe("SidebarMenu", () => {
  beforeEach(() => {
    logoutSpy.mockClear();
    seedFamilyStore({
      name: "Test Family",
      members: [{ id: "m1", name: "Alice", color: "coral" }],
    });
    useAppStore.setState({ isSidebarOpen: true });
  });

  it("closes on Escape", async () => {
    const { user } = renderWithUser(<SidebarMenu />);
    expect(screen.getByText("Test Family")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(useAppStore.getState().isSidebarOpen).toBe(false);
  });

  it("shows each member's chosen picture", () => {
    seedFamilyStore({
      name: "Test Family",
      members: [
        { id: "m1", name: "Alice", color: "coral", avatarUrl: "builtin:fox" },
      ],
    });
    const { container } = renderWithUser(<SidebarMenu />);
    expect(
      container.ownerDocument.querySelector('svg[data-avatar-key="fox"]'),
    ).not.toBeNull();
  });

  it("orders menu rows: Post a Message, Settings, Install app, Sign Out", () => {
    renderWithUser(<SidebarMenu />);

    const nav = screen.getByRole("navigation");
    const labels = within(nav)
      .getAllByRole("button")
      .map((button) => button.textContent?.trim());
    expect(labels).toEqual([
      "Post a Message",
      "Start a family poll",
      "Guest Wi-Fi & Caregiver",
      "Settings",
      "Install app",
      "Sign Out",
    ]);
  });

  it("opens the Settings page from the Settings row, closing the menu", async () => {
    useAppStore.setState({ activeModule: "meals", isSidebarOpen: true });
    const { user } = renderWithUser(<SidebarMenu />);

    await user.click(screen.getByRole("button", { name: "Settings" }));

    expect(useAppStore.getState().activeModule).toBe("settings");
    expect(useAppStore.getState().isSidebarOpen).toBe(false);
    // Back returns to the page it came from.
    useAppStore.getState().closeSettings();
    expect(useAppStore.getState().activeModule).toBe("meals");
  });

  it("requires confirmation before signing out", async () => {
    const { user } = renderWithUser(<SidebarMenu />);
    await user.click(screen.getByRole("button", { name: /sign out/i }));
    expect(logoutSpy).not.toHaveBeenCalled();

    // confirmation dialog appears
    await user.click(
      screen.getByRole("button", { name: /^sign out$/i, hidden: false }),
    );
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });
});

// The wall's Power button (user, 2026-12-09): the Pi 5 has no sleep, so the
// wall's own helper shuts it down; its power button starts it again. It moved
// from the rail to the bottom of this menu (user, 2026-12-13).
describe("SidebarMenu Power (wall only)", () => {
  beforeEach(() => {
    seedFamilyStore({
      name: "Test Family",
      members: [{ id: "m1", name: "Alice", color: "coral" }],
    });
    useAppStore.setState({ isSidebarOpen: true });
  });
  afterEach(() => useDisplayStore.setState({ mode: "standard" }));

  function helper({ answers = true } = {}) {
    const calls: string[] = [];
    server.use(
      http.get(`${AGENT_URL}/status`, () =>
        answers ? HttpResponse.json({ playing: false }) : HttpResponse.error(),
      ),
      http.post(`${AGENT_URL}/shutdown`, () => {
        calls.push("shutdown");
        return HttpResponse.json({ message: "Turning off." }, { status: 202 });
      }),
      http.post(`${AGENT_URL}/sleep`, () => {
        calls.push("sleep");
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return calls;
  }

  it("is not offered off the wall", async () => {
    helper();
    renderWithUser(<SidebarMenu />);
    await new Promise((r) => setTimeout(r, 50));
    expect(
      screen.queryByRole("button", { name: /^power$/i }),
    ).not.toBeInTheDocument();
  });

  it("is not offered on a wall screen without the helper", async () => {
    useDisplayStore.setState({ mode: "wall" });
    helper({ answers: false });
    renderWithUser(<SidebarMenu />);
    await new Promise((r) => setTimeout(r, 50));
    expect(
      screen.queryByRole("button", { name: /^power$/i }),
    ).not.toBeInTheDocument();
  });

  it("is the menu's last row, below Sign Out", async () => {
    useDisplayStore.setState({ mode: "wall" });
    helper();
    renderWithUser(<SidebarMenu />);
    await screen.findByRole("button", { name: /^power$/i });
    const labels = within(screen.getByRole("navigation"))
      .getAllByRole("button")
      .map((button) => button.textContent?.trim());
    expect(labels.at(-1)).toBe("Power");
    expect(labels.at(-2)).toBe("Sleep");
    expect(labels.at(-3)).toBe("Sign Out");
  });

  // Sleep (user, 2026-12-13): dark at once instead of after the hour-long idle
  // timer; a touch wakes it. No question asked: nothing is lost.
  it("Sleep turns the screen off at once and closes the menu", async () => {
    useDisplayStore.setState({ mode: "wall" });
    const calls = helper();
    const { user } = renderWithUser(<SidebarMenu />);
    await user.click(await screen.findByRole("button", { name: /^sleep$/i }));
    await waitFor(() => expect(calls).toEqual(["sleep"]));
    expect(useAppStore.getState().isSidebarOpen).toBe(false);
  });

  it("offers no Sleep off the wall", async () => {
    helper();
    renderWithUser(<SidebarMenu />);
    await new Promise((r) => setTimeout(r, 50));
    expect(
      screen.queryByRole("button", { name: /^sleep$/i }),
    ).not.toBeInTheDocument();
  });

  it("asks first; Cancel leaves the screen on", async () => {
    useDisplayStore.setState({ mode: "wall" });
    const calls = helper();
    const { user } = renderWithUser(<SidebarMenu />);
    await user.click(await screen.findByRole("button", { name: /^power$/i }));
    expect(
      await screen.findByRole("dialog", { name: /turn off the wall screen/i }),
    ).toHaveTextContent(/press the button on the Pi/i);
    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(calls).toEqual([]);
  });

  // The explanation sat inside the dialog header, a row, so it became a wide
  // second column beside a squeezed title (user, 2026-12-10).
  it("puts the explanation under the question, not beside it", async () => {
    useDisplayStore.setState({ mode: "wall" });
    helper();
    const { user } = renderWithUser(<SidebarMenu />);
    await user.click(await screen.findByRole("button", { name: /^power$/i }));
    const title = await screen.findByRole("heading", {
      name: /turn off the wall screen/i,
    });
    const explanation = screen.getByText(/the screen goes dark/i);
    expect(title.parentElement).not.toContainElement(explanation);
    expect(
      title.compareDocumentPosition(explanation) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("turns the screen off when confirmed", async () => {
    useDisplayStore.setState({ mode: "wall" });
    const calls = helper();
    const { user } = renderWithUser(<SidebarMenu />);
    await user.click(await screen.findByRole("button", { name: /^power$/i }));
    await user.click(
      await screen.findByRole("button", { name: /^turn off$/i }),
    );
    expect(await screen.findByText(/turning off/i)).toBeInTheDocument();
    expect(calls).toEqual(["shutdown"]);
  });
});

describe("SidebarMenu personal themes", () => {
  beforeEach(() => {
    useThemeStore.setState({
      mode: "single",
      selection: { kind: "builtin", id: "default" },
      appliedPacks: {},
      person: null,
    });
    useAppStore.setState({ isSidebarOpen: true });
  });

  it("shows a kid's own theme when their name is tapped", async () => {
    seedFamilyStore({
      name: "Test Family",
      members: [
        {
          id: "mom",
          name: "Mom",
          color: "coral",
          role: "PARENT",
          hasPin: true,
        },
        {
          id: "maya",
          name: "Maya",
          color: "teal",
          role: "KID",
          theme: "builtin:midnight",
        },
      ],
    });
    const { user } = renderWithUser(<SidebarMenu />);

    await user.click(screen.getByRole("button", { name: /Maya/ }));

    await waitFor(() =>
      expect(useThemeStore.getState().person?.memberId).toBe("maya"),
    );
  });

  it("shows a parent's own theme only once their PIN opens the profile", async () => {
    seedFamilyStore({
      name: "Test Family",
      members: [
        {
          id: "mom",
          name: "Mom",
          color: "coral",
          role: "PARENT",
          hasPin: true,
          theme: "builtin:sunrise",
        },
      ],
    });
    const { user } = renderWithUser(<SidebarMenu />);

    await user.click(screen.getByRole("button", { name: /Mom/ }));
    expect(await screen.findByLabelText("Mom's PIN")).toBeInTheDocument();
    expect(useThemeStore.getState().person).toBeNull();

    for (const digit of "2468") {
      await user.click(
        screen.getByRole("button", { name: digit, exact: true }),
      );
    }

    await waitFor(() =>
      expect(useThemeStore.getState().resolved.theme).toBe("sunrise"),
    );
  });
});
