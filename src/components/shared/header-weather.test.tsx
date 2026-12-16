import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "@/stores";
import { testWeather } from "@/test/fixtures/weather";
import { seedMockWeather } from "@/test/mocks/handlers";
import { setupMswServer } from "@/test/mocks/server";
import { render, renderWithUser, screen } from "@/test/test-utils";
import { HeaderWeather } from "./header-weather";

setupMswServer();

describe("HeaderWeather", () => {
  beforeEach(() => {
    useAppStore.setState({ activeModule: null });
  });

  it("sums up today and the coming days", async () => {
    seedMockWeather(testWeather);
    render(<HeaderWeather />);

    const weather = await screen.findByRole("button", {
      name: /open the weather/i,
    });
    expect(weather).toHaveTextContent("72°");
    expect(weather).toHaveTextContent("Partly cloudy");
    expect(weather).toHaveTextContent("75° / 61°");

    // Today is the summary, so the days start tomorrow.
    const days = screen.getAllByTestId("header-weather-day");
    expect(days).toHaveLength(2);
    expect(days[0]).toHaveTextContent("Mon");
    expect(days[0]).toHaveTextContent("68°/58°");
    expect(days[0]).toHaveTextContent("80%");
    expect(days[1]).toHaveTextContent("Tue");
    expect(days[1]).not.toHaveTextContent("%");
  });

  it("leaves out a small chance of rain", async () => {
    const [today, next, last] = testWeather.daily;
    seedMockWeather({
      ...testWeather,
      daily: [today, { ...next, precipitationChance: 5 }, last],
    });
    render(<HeaderWeather />);

    const days = await screen.findAllByTestId("header-weather-day");
    expect(days[0]).not.toHaveTextContent("%");
  });

  it("opens the Weather screen when tapped", async () => {
    seedMockWeather(testWeather);
    const { user } = renderWithUser(<HeaderWeather />);

    await user.click(
      await screen.findByRole("button", { name: /open the weather/i }),
    );
    expect(useAppStore.getState().activeModule).toBe("weather");
  });

  it("shows nothing without a location", async () => {
    render(<HeaderWeather />);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
