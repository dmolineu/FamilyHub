import type { WeatherData, WeatherDetail } from "@/lib/types";

export const testWeather: WeatherData = {
  location: "San Diego, California",
  updatedAt: "2026-06-21T18:00:00Z",
  current: {
    temperature: 72,
    weatherCode: 2,
    description: "Partly cloudy",
    isDay: true,
  },
  daily: [
    {
      date: "2026-06-21",
      weatherCode: 2,
      description: "Partly cloudy",
      high: 75,
      low: 61,
      precipitationChance: 10,
    },
    {
      date: "2026-06-22",
      weatherCode: 63,
      description: "Rain",
      high: 68,
      low: 58,
      precipitationChance: 80,
    },
    {
      date: "2026-06-23",
      weatherCode: 0,
      description: "Clear sky",
      high: 77,
      low: 60,
      precipitationChance: null,
    },
  ],
};

/** The Weather screen's forecast for one place (GET /weather/detail). */
export function testWeatherDetail(location: string): WeatherDetail {
  return {
    location,
    timezone: "America/Chicago",
    updatedAt: "2026-12-11T21:00:00Z",
    current: {
      temperature: 33,
      feelsLike: 26,
      humidity: 81,
      windSpeed: 12,
      windGusts: 21,
      windDirection: "NW",
      uvIndex: 2,
      precipitation: 0.02,
      weatherCode: 71,
      description: "Light snow",
      isDay: true,
    },
    hourly: [
      {
        time: "2026-12-11T15:00:00",
        temperature: 33,
        weatherCode: 71,
        description: "Light snow",
        isDay: true,
        precipitationChance: 40,
      },
      {
        time: "2026-12-11T16:00:00",
        temperature: 31,
        weatherCode: 3,
        description: "Overcast",
        isDay: false,
        precipitationChance: null,
      },
    ],
    daily: [
      {
        date: "2026-12-11",
        weatherCode: 73,
        description: "Snow",
        high: 36,
        low: 22,
        precipitationChance: 55,
        precipitationSum: 0.13,
        uvIndexMax: 3,
        windSpeedMax: 18,
        sunrise: "07:40:00",
        sunset: "16:54:00",
      },
      {
        date: "2026-12-12",
        weatherCode: 0,
        description: "Clear sky",
        high: 41,
        low: 25,
        precipitationChance: null,
        precipitationSum: 0,
        uvIndexMax: 2,
        windSpeedMax: 9,
        sunrise: "07:41:00",
        sunset: "16:54:00",
      },
    ],
  };
}
