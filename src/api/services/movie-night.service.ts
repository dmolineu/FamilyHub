import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  MovieNightFilter,
  MovieNightMovie,
} from "@/lib/types";

/** Movie Night: the family's Plex movies, read through the API (the Plex token stays there). */
export const movieNightService = {
  async getConfig(): Promise<ApiResponse<{ enabled: boolean }>> {
    return httpClient.get<ApiResponse<{ enabled: boolean }>>(
      "/movie-night/config",
    );
  },

  async getMovies(
    filter: MovieNightFilter,
  ): Promise<ApiResponse<MovieNightMovie[]>> {
    const params = new URLSearchParams();
    if (filter.maxMinutes) params.set("maxMinutes", String(filter.maxMinutes));
    if (filter.unwatched) params.set("unwatched", "true");
    if (filter.holiday) params.set("holiday", "true");
    const query = params.toString();
    return httpClient.get<ApiResponse<MovieNightMovie[]>>(
      `/movie-night/movies${query ? `?${query}` : ""}`,
    );
  },

  async poster(ratingKey: string): Promise<Blob> {
    return httpClient.getBlob(
      `/movie-night/movies/${encodeURIComponent(ratingKey)}/poster`,
    );
  },
};
