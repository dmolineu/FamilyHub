import type { ApiResponse } from "./api-response";

export interface WeatherCurrent {
  /** Whole degrees Fahrenheit. */
  temperature: number;
  weatherCode: number;
  description: string;
  isDay: boolean;
}

export interface WeatherDay {
  /** Calendar date in the family's timezone, yyyy-MM-dd. */
  date: string;
  weatherCode: number;
  description: string;
  high: number;
  low: number;
  precipitationChance: number | null;
}

export interface WeatherData {
  location: string;
  updatedAt: string;
  current: WeatherCurrent;
  daily: WeatherDay[];
}

/** GET /weather answers 204 (no body) until the family sets a location. */
export type WeatherApiResponse = ApiResponse<WeatherData>;

/**
 * A place on the Weather screen. The family's default has no id (it is the family's
 * own weather location, which the Home card and the screensaver read) and comes first.
 */
export interface WeatherPlace {
  id: string | null;
  name: string;
  isDefault: boolean;
}

/** POST /weather/places: a city and state or a ZIP code, with a parent's PIN. */
export interface AddWeatherPlaceRequest {
  query: string;
  approverMemberId: string;
  pin: string;
}

/** Conditions now. Whole °F and mph; rain in inches. */
export interface WeatherDetailCurrent {
  temperature: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  windGusts: number;
  /** A compass point, such as "NW". */
  windDirection: string;
  uvIndex: number;
  precipitation: number;
  weatherCode: number;
  description: string;
  isDay: boolean;
}

/** One of the next 24 hours. */
export interface WeatherHour {
  /** The place's own local time, yyyy-MM-ddTHH:mm:ss (no zone). */
  time: string;
  temperature: number;
  weatherCode: number;
  description: string;
  isDay: boolean;
  precipitationChance: number | null;
}

/** One of the next 7 days. */
export interface WeatherDetailDay extends WeatherDay {
  precipitationSum: number;
  uvIndexMax: number;
  windSpeedMax: number;
  /** The place's own local time, HH:mm:ss; null on a polar day or night. */
  sunrise: string | null;
  sunset: string | null;
}

/** GET /weather/detail: the Weather screen for one place. */
export interface WeatherDetail {
  location: string;
  /** The place's IANA zone, such as "America/Chicago". */
  timezone: string;
  updatedAt: string;
  current: WeatherDetailCurrent;
  hourly: WeatherHour[];
  daily: WeatherDetailDay[];
}
