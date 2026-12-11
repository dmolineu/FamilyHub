import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember, WeatherPlace } from "@/lib/types";
import {
  getMockWeatherPlaces,
  seedMockWeatherPlaces,
  setupMswServer,
} from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { WeatherView } from "./weather-view";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

const PLACES: WeatherPlace[] = [
  { id: null, name: "San Diego, California", isDefault: true },
  { id: "omaha", name: "Omaha, Nebraska", isDefault: false },
  { id: "monterey", name: "Monterey, California", isDefault: false },
];

async function tapPin(
  user: ReturnType<typeof renderWithUser>["user"],
  pin: string,
) {
  for (const digit of pin) {
    await user.click(screen.getByRole("button", { name: digit }));
  }
}

describe("WeatherView", () => {
  beforeEach(() => {
    seedFamilyStore({ name: "F", members: MEMBERS });
    seedMockWeatherPlaces(PLACES);
  });

  it("opens on the default place with every place as a tab", async () => {
    renderWithUser(<WeatherView />);

    const tabs = await screen.findByRole("tablist", { name: "Places" });
    const names = within(tabs)
      .getAllByRole("tab")
      .map((tab) => tab.textContent);
    expect(names).toEqual([
      expect.stringContaining("San Diego, California"),
      "Omaha, Nebraska",
      "Monterey, California",
    ]);
    expect(
      within(tabs).getByRole("tab", { name: /San Diego/ }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByRole("heading", { name: "San Diego, California" }),
    ).toBeInTheDocument();
  });

  it("shows conditions now, the next hours, the coming days and the sun", async () => {
    renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    const now = screen.getByRole("region", { name: "Now" });
    expect(now).toHaveTextContent("33°");
    expect(now).toHaveTextContent("Light snow");
    expect(now).toHaveTextContent("Feels like 26°");
    expect(now).toHaveTextContent("H 36° L 22°");

    const details = screen.getByRole("region", { name: "Details" });
    expect(details).toHaveTextContent("Humidity81%");
    expect(details).toHaveTextContent("Wind12 mph NW");
    expect(details).toHaveTextContent("Gusts 21 mph");
    expect(details).toHaveTextContent("UV index2 Low");
    expect(details).toHaveTextContent("Sunrise7:40 AM");
    expect(details).toHaveTextContent("Sunset4:54 PM");

    const hours = within(
      screen.getByRole("region", { name: "Next 24 hours" }),
    ).getAllByRole("listitem");
    expect(hours[0]).toHaveTextContent("Now");
    expect(hours[0]).toHaveTextContent("33°");
    expect(hours[0]).toHaveTextContent("40%");
    expect(hours[1]).toHaveTextContent("4 PM");
    expect(hours[1]).not.toHaveTextContent("%");

    const days = within(
      screen.getByRole("region", { name: "Next 7 days" }),
    ).getAllByRole("listitem");
    expect(days[0]).toHaveTextContent("Today");
    expect(days[0]).toHaveTextContent("Snow");
    expect(days[0]).toHaveTextContent("55%");
    expect(days[0]).toHaveTextContent("22°");
    expect(days[0]).toHaveTextContent("36°");
    expect(days[1]).toHaveTextContent("Sat");
  });

  it("switches to another place when its tab is tapped", async () => {
    const { user } = renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    await user.click(screen.getByRole("tab", { name: "Omaha, Nebraska" }));

    expect(
      await screen.findByRole("heading", { name: "Omaha, Nebraska" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Omaha, Nebraska" }),
    ).toHaveAttribute("aria-selected", "true");
  });

  it("adds a place after a parent's PIN", async () => {
    const { user } = renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    await user.click(screen.getByRole("button", { name: "Add a place" }));
    await user.type(
      screen.getByLabelText("City and state, or ZIP code"),
      "Boise, ID",
    );
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Who is adding a place?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");

    expect(
      await screen.findByRole("tab", { name: "Boise, ID" }),
    ).toBeInTheDocument();
    expect(getMockWeatherPlaces().map((p) => p.name)).toContain("Boise, ID");
  });

  it("says why a place could not be added", async () => {
    const { user } = renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    await user.click(screen.getByRole("button", { name: "Add a place" }));
    await user.type(
      screen.getByLabelText("City and state, or ZIP code"),
      "Nowhere",
    );
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");

    expect(
      await screen.findByText(/Could not find that location/),
    ).toBeInTheDocument();
  });

  it("makes a saved place the default after a parent's PIN", async () => {
    const { user } = renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });
    await user.click(screen.getByRole("tab", { name: "Omaha, Nebraska" }));
    await screen.findByRole("heading", { name: "Omaha, Nebraska" });

    await user.click(screen.getByRole("button", { name: "Make default" }));
    expect(
      screen.getByText("Who is making Omaha, Nebraska the default?"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");

    await waitFor(() =>
      expect(getMockWeatherPlaces()[0]).toMatchObject({
        name: "Omaha, Nebraska",
        isDefault: true,
      }),
    );
    const tabs = await screen.findByRole("tablist", { name: "Places" });
    await waitFor(() =>
      expect(within(tabs).getAllByRole("tab")[0]).toHaveTextContent(
        "Omaha, Nebraska",
      ),
    );
    // The screen stays on Omaha, now the default.
    expect(
      await screen.findByRole("heading", { name: "Omaha, Nebraska" }),
    ).toBeInTheDocument();
  });

  it("removes a saved place after a parent's PIN and goes back to the default", async () => {
    const { user } = renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });
    await user.click(screen.getByRole("tab", { name: "Monterey, California" }));
    await screen.findByRole("heading", { name: "Monterey, California" });

    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");

    await waitFor(() =>
      expect(
        screen.queryByRole("tab", { name: "Monterey, California" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      await screen.findByRole("heading", { name: "San Diego, California" }),
    ).toBeInTheDocument();
  });

  it("offers neither Make default nor Remove on the default place", async () => {
    renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    expect(
      screen.queryByRole("button", { name: "Make default" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Remove" }),
    ).not.toBeInTheDocument();
  });

  it("explains how to start when no place is set", async () => {
    seedMockWeatherPlaces([]);
    renderWithUser(<WeatherView />);

    expect(await screen.findByText(/No places yet/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add a place" }),
    ).toBeInTheDocument();
  });

  it("makes the first place added the default", async () => {
    seedMockWeatherPlaces([]);
    const { user } = renderWithUser(<WeatherView />);

    await user.click(
      await screen.findByRole("button", { name: "Add a place" }),
    );
    await user.type(
      screen.getByLabelText("City and state, or ZIP code"),
      "Omaha, NE",
    );
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");

    expect(
      await screen.findByRole("heading", { name: "Omaha, NE" }),
    ).toBeInTheDocument();
    expect(getMockWeatherPlaces()).toEqual([
      { id: null, name: "Omaha, NE", isDefault: true },
    ]);
  });
});
