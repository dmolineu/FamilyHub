import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useThemeStore } from "@/stores/theme-store";
import {
  ThemeBackground,
  ThemeHeaderLogo,
  ThemeHomeBanner,
  ThemeMascots,
} from "./theme-decor";

const PNG_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function selectPack(
  slots: {
    headerLogo?: string;
    homeBanner?: string;
    mascots?: string[];
  },
  images: Record<string, string> = {
    logo: PNG_PIXEL,
    petco: PNG_PIXEL,
    pikachu: PNG_PIXEL,
  },
) {
  useThemeStore.getState().cachePack({
    id: "p1",
    name: "Padres",
    dark: true,
    tokens: {},
    images,
    slots,
  });
  useThemeStore.getState().setSelection({ kind: "pack", id: "p1" });
}

beforeEach(() => {
  useThemeStore.setState({
    mode: "single",
    selection: { kind: "builtin", id: "default" },
    daySelection: { kind: "builtin", id: "default" },
    nightSelection: { kind: "builtin", id: "midnight" },
    daytime: true,
    appliedPacks: {},
  });
});

describe("theme decoration slots", () => {
  it("render nothing for a built-in look", () => {
    render(
      <>
        <ThemeHeaderLogo />
        <ThemeHomeBanner />
        <ThemeMascots />
      </>,
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByTestId("theme-mascots")).not.toBeInTheDocument();
  });

  // A banner not shaped like the 1920x440 slot (a family's own artwork) lost its
  // edges to object-cover: "Molineu Family Hub" was cut off on the wall (2026-12-11).
  it("shows the whole home banner at its own proportions, never cropped", () => {
    selectPack({ homeBanner: "petco" });
    render(<ThemeHomeBanner />);
    const banner = screen.getByTestId("theme-home-banner");
    expect(banner.className).not.toMatch(/object-cover/);
    expect(banner.className).not.toMatch(/(^|\s)(xl:)?h-(40|52)(\s|$)/);
    expect(banner.className).toMatch(/\bh-auto\b/);
    expect(banner.className).toMatch(/\bw-auto\b/);
    expect(banner.className).toMatch(/\bmax-w-full\b/);
    expect(banner.className).toMatch(/\bmax-h-40\b/);
    expect(banner.className).toMatch(/\bxl:max-h-52\b/);
    // In the dashboard's flex column a stretched <img> would be distorted.
    expect(banner.className).toMatch(/\bself-center\b/);
  });

  it("show the pack's header logo, home banner and mascots from its image slots", () => {
    selectPack({
      headerLogo: "logo",
      homeBanner: "petco",
      mascots: ["pikachu", "missing-key"],
    });
    render(
      <>
        <ThemeHeaderLogo />
        <ThemeHomeBanner />
        <ThemeMascots />
      </>,
    );
    const logo = screen.getByRole("img", { name: "Padres" });
    expect(logo).toHaveAttribute("src", PNG_PIXEL);
    expect(screen.getByTestId("theme-home-banner")).toHaveAttribute(
      "src",
      PNG_PIXEL,
    );
    // Decorative mascots are hidden from assistive tech; an unknown key is skipped.
    const mascots = screen.getByTestId("theme-mascots");
    expect(mascots).toHaveAttribute("aria-hidden", "true");
    expect(mascots.querySelectorAll("img")).toHaveLength(1);
  });

  it("show up to six mascots in the order the pack lists them", () => {
    const images: Record<string, string> = {};
    for (let i = 1; i <= 7; i += 1) images[`m${i}`] = PNG_PIXEL;
    selectPack({ mascots: Object.keys(images) }, images);
    render(<ThemeMascots />);
    expect(
      screen.getByTestId("theme-mascots").querySelectorAll("img"),
    ).toHaveLength(6);
  });

  it("replace every mascot when the look changes, even pictures whose data starts alike", () => {
    // Same-size PNGs share their first 64 characters (signature, width,
    // height), which is how a Pokémon pack's mascots look.
    const alike: Record<string, string> = {};
    for (let i = 1; i <= 6; i += 1) {
      alike[`m${i}`] = `data:image/png;base64,${"A".repeat(60)}B${i}`;
    }
    selectPack({ mascots: Object.keys(alike) }, alike);
    render(<ThemeMascots />);
    expect(
      screen.getByTestId("theme-mascots").querySelectorAll("img"),
    ).toHaveLength(6);

    act(() => {
      useThemeStore.getState().cachePack({
        id: "p2",
        name: "Padres",
        dark: true,
        tokens: {},
        images: { cap: PNG_PIXEL },
        slots: { mascots: ["cap"] },
      });
      useThemeStore.getState().setSelection({ kind: "pack", id: "p2" });
    });
    const left = screen.getByTestId("theme-mascots").querySelectorAll("img");
    expect(left).toHaveLength(1);
    expect(left[0]).toHaveAttribute("src", PNG_PIXEL);
  });

  it("paint a full-screen backdrop only when the pack has a background image", () => {
    const { unmount } = render(<ThemeBackground />);
    expect(screen.queryByTestId("theme-background")).not.toBeInTheDocument();
    unmount();

    selectPack({}, { background: PNG_PIXEL });
    render(<ThemeBackground />);
    const backdrop = screen.getByTestId("theme-background");
    expect(backdrop).toHaveAttribute("aria-hidden", "true");
    expect(backdrop.style.backgroundImage).toContain(PNG_PIXEL);
  });

  it("render nothing for slots the pack does not fill", () => {
    selectPack({ headerLogo: "logo" });
    render(
      <>
        <ThemeHomeBanner />
        <ThemeMascots />
      </>,
    );
    expect(screen.queryByTestId("theme-home-banner")).not.toBeInTheDocument();
    expect(screen.queryByTestId("theme-mascots")).not.toBeInTheDocument();
  });
});
