import { httpClient } from "@/api/client";
import type {
  AddWeatherPlaceRequest,
  ApiResponse,
  ParentPinRequest,
  WeatherApiResponse,
  WeatherDetail,
  WeatherPlace,
} from "@/lib/types";

export const weatherService = {
  /** Resolves to null when the API answers 204 (no location configured). */
  async getWeather(): Promise<WeatherApiResponse | null> {
    // React Query treats undefined data as an error, so a 204 becomes null.
    return (
      (await httpClient.get<WeatherApiResponse | undefined>("/weather")) ?? null
    );
  },

  /** The Weather screen's places, the default first. */
  async places(): Promise<ApiResponse<WeatherPlace[]>> {
    return httpClient.get<ApiResponse<WeatherPlace[]>>("/weather/places");
  },

  /**
   * The Weather screen for one place: the default when `placeId` is null.
   * Resolves to null when the default is asked for and none is set (204).
   */
  async detail(
    placeId: string | null,
  ): Promise<ApiResponse<WeatherDetail> | null> {
    const query = placeId ? `?place=${encodeURIComponent(placeId)}` : "";
    return (
      (await httpClient.get<ApiResponse<WeatherDetail> | undefined>(
        `/weather/detail${query}`,
      )) ?? null
    );
  },

  /** Adds a place to track; needs a parent's PIN. */
  async addPlace(
    request: AddWeatherPlaceRequest,
  ): Promise<ApiResponse<WeatherPlace>> {
    return httpClient.post<ApiResponse<WeatherPlace>>(
      "/weather/places",
      request,
    );
  },

  /** Stops tracking a saved place; needs a parent's PIN. */
  async removePlace(id: string, request: ParentPinRequest): Promise<void> {
    await httpClient.delete<void>(
      `/weather/places/${encodeURIComponent(id)}`,
      request,
    );
  },

  /** Makes a saved place the default; the old default stays saved. */
  async makeDefault(
    id: string,
    request: ParentPinRequest,
  ): Promise<ApiResponse<WeatherPlace[]>> {
    return httpClient.post<ApiResponse<WeatherPlace[]>>(
      `/weather/places/${encodeURIComponent(id)}/default`,
      request,
    );
  },
};
