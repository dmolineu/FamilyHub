import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember, WeatherDetail, WeatherPlace } from "@/lib/types";
import { testWeatherDetail } from "@/test/fixtures/weather";
import {
  API_BASE,
  getMockWeatherPlaces,
  seedMockWeatherPlaces,
  server,
  setupMswServer,
} from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { tempColour, WeatherView } from "./weather-view";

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

/** Serves this detail for every place, for a test that needs other numbers. */
function serveDetail(change: (detail: WeatherDetail) => void) {
  server.use(
    http.get(`${API_BASE}/weather/detail`, () => {
      const detail = testWeatherDetail("San Diego, California");
      change(detail);
      return HttpResponse.json({ data: detail, message: "" });
    }),
  );
}

/** The cards for the places not on show, at the bottom of the screen. */
function otherPlaces() {
  return screen.getByRole("region", { name: "Other places" });
}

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

  it("opens on the default place, with the others as cards at the bottom", async () => {
    renderWithUser(<WeatherView />);

    expect(
      await screen.findByRole("heading", { name: "San Diego, California" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    const cards = within(otherPlaces()).getAllByRole("button");
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual([
      "Show Omaha, Nebraska",
      "Show Monterey, California",
    ]);
  });

  it("gives each card the place's temperature now and its next two days", async () => {
    renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    const omaha = within(otherPlaces()).getByRole("button", {
      name: "Show Omaha, Nebraska",
    });
    await waitFor(() => expect(omaha).toHaveTextContent("33°"));
    expect(omaha).toHaveTextContent("Omaha, Nebraska");
    expect(omaha).toHaveTextContent(/FRI.*36° \/ 22°/);
    expect(omaha).toHaveTextContent(/SAT.*41° \/ 25°/);
  });

  it("shows the place's date and time, the temperature, feels like and the sky", async () => {
    renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    // 21:00 UTC is 3 PM in the place's own zone (Chicago in the fixture).
    expect(
      await screen.findByText("Friday, December 11, 3:00 PM"),
    ).toBeInTheDocument();
    const now = screen.getByRole("region", { name: "Now" });
    expect(now).toHaveTextContent("33°F");
    expect(now).toHaveTextContent("Feels like 26°");
    expect(now).toHaveTextContent("Light snow");
  });

  it("shows wind, the sun's day and humidity in one row", async () => {
    renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    const row = await screen.findByRole("region", {
      name: "Wind, sun and humidity",
    });
    expect(
      within(row).getByLabelText("Wind 12 mph from the NW"),
    ).toBeInTheDocument();
    // 7:40 AM to 4:54 PM.
    expect(row).toHaveTextContent("9 h 14 min");
    expect(row).toHaveTextContent("7:40 AM");
    expect(row).toHaveTextContent("4:54 PM");
    expect(row).toHaveTextContent("81%");
    expect(row).toHaveTextContent("Humidity");
  });

  it("lists each coming day with its date, high, low-to-high bar and chance of rain", async () => {
    renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    const days = within(
      await screen.findByRole("region", { name: "Coming days" }),
    ).getAllByRole("listitem");
    expect(days).toHaveLength(2);
    expect(days[0]).toHaveTextContent(/^FRI11/);
    expect(days[0]).toHaveTextContent("36°");
    expect(days[0]).toHaveTextContent("22°");
    expect(days[0]).toHaveTextContent("55%");
    expect(
      within(days[0]).getByLabelText("Snow, low 22°, high 36°"),
    ).toBeInTheDocument();
    expect(days[1]).toHaveTextContent(/^SAT12/);
    expect(days[1]).not.toHaveTextContent("%");
  });

  it("shows every day the forecast has, two weeks of them", async () => {
    serveDetail((detail) => {
      const first = detail.daily[0];
      detail.daily = Array.from({ length: 14 }, (_, i) => ({
        ...first,
        date: `2026-12-${String(11 + i).padStart(2, "0")}`,
      }));
    });
    renderWithUser(<WeatherView />);

    const list = await screen.findByRole("region", { name: "Coming days" });
    await waitFor(() =>
      expect(within(list).getAllByRole("listitem")).toHaveLength(14),
    );
    expect(within(list).getAllByRole("listitem")[13]).toHaveTextContent(
      /^THU24/,
    );
  });

  it("says a small chance of rain as under 10%", async () => {
    serveDetail((detail) => {
      detail.daily[1] = { ...detail.daily[1], precipitationChance: 4 };
    });
    renderWithUser(<WeatherView />);

    const days = within(
      await screen.findByRole("region", { name: "Coming days" }),
    ).getAllByRole("listitem");
    expect(days[1]).toHaveTextContent("<10%");
  });

  it("colours the bar by temperature, cold to hot", () => {
    const colours = [10, 40, 50, 60, 70, 80, 95].map(tempColour);
    expect(new Set(colours).size).toBe(colours.length);
    expect(tempColour(10)).toBe(tempColour(20));
  });

  it("places Details second and Next 24 hours above Coming days", async () => {
    renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    const details = await screen.findByRole("region", { name: "Details" });
    expect(details).toHaveTextContent("UV index2 Low");
    expect(details).toHaveTextContent("Gusts21 mph");
    expect(details).toHaveTextContent("Rain today55%");
    expect(details).toHaveTextContent("0.13 in");

    const wind = screen.getByRole("region", { name: "Wind, sun and humidity" });
    const hourly = screen.getByRole("region", { name: "Next 24 hours" });
    const days = screen.getByRole("region", { name: "Coming days" });
    expect(
      details.compareDocumentPosition(wind) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      hourly.compareDocumentPosition(days) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const hours = within(hourly).getAllByRole("listitem");
    expect(hours[0]).toHaveTextContent("Now");
    expect(hours[0]).toHaveTextContent("33°");
    expect(hours[0]).toHaveTextContent("40%");
    expect(hours[1]).toHaveTextContent("4 PM");
    expect(hours[1]).not.toHaveTextContent("%");
  });

  it("switches to a place when its card is tapped, and the old one becomes a card", async () => {
    const { user } = renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });

    await user.click(
      within(otherPlaces()).getByRole("button", {
        name: "Show Omaha, Nebraska",
      }),
    );

    expect(
      await screen.findByRole("heading", { name: "Omaha, Nebraska" }),
    ).toBeInTheDocument();
    const cards = within(otherPlaces()).getAllByRole("button");
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual([
      "Show San Diego, California",
      "Show Monterey, California",
    ]);
    expect(within(cards[0]).getByLabelText("Default")).toBeInTheDocument();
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
      await screen.findByRole("heading", { name: "Boise, ID" }),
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
    await user.click(
      screen.getByRole("button", { name: "Show Omaha, Nebraska" }),
    );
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
    // San Diego is no longer the default: its card loses the star.
    await waitFor(() =>
      expect(
        within(
          screen.getByRole("button", { name: "Show San Diego, California" }),
        ).queryByLabelText("Default"),
      ).not.toBeInTheDocument(),
    );
    // The screen stays on Omaha, now the default.
    expect(
      await screen.findByRole("heading", { name: "Omaha, Nebraska" }),
    ).toBeInTheDocument();
  });

  it("removes a saved place after a parent's PIN and goes back to the default", async () => {
    const { user } = renderWithUser(<WeatherView />);
    await screen.findByRole("heading", { name: "San Diego, California" });
    await user.click(
      screen.getByRole("button", { name: "Show Monterey, California" }),
    );
    await screen.findByRole("heading", { name: "Monterey, California" });

    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Show Monterey, California" }),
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
