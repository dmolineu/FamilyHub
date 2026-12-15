import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  MovieAsk,
  MovieAskRequest,
  MovieNightFilter,
  MovieNightMovie,
  SeerrMovie,
} from "@/lib/types";

/** Whether Movie Night is set up, and whether asking Seerr for new movies is. */
export interface MovieNightConfig {
  enabled: boolean;
  /** Absent from an API older than the asks. */
  asksEnabled?: boolean;
}

/**
 * Movie Night: the family's Plex movies and asks for new ones through Seerr, read
 * through the API (the Plex token and the Seerr key stay there). Approving or
 * declining an ask needs a parent's unlock, which the HTTP client sends as
 * X-Parent-Pass while it lasts; a parent's own ask carries it too, so it goes to
 * Seerr at once.
 */
export const movieNightService = {
  async getConfig(): Promise<ApiResponse<MovieNightConfig>> {
    return httpClient.get<ApiResponse<MovieNightConfig>>("/movie-night/config");
  },

  async searchSeerr(query: string): Promise<ApiResponse<SeerrMovie[]>> {
    return httpClient.get<ApiResponse<SeerrMovie[]>>(
      `/movie-night/asks/search?query=${encodeURIComponent(query)}`,
    );
  },

  async seerrPoster(posterPath: string): Promise<Blob> {
    return httpClient.getBlob(
      `/movie-night/asks/poster?path=${encodeURIComponent(posterPath)}`,
    );
  },

  async getAsks(): Promise<ApiResponse<MovieAsk[]>> {
    return httpClient.get<ApiResponse<MovieAsk[]>>("/movie-night/asks");
  },

  async ask(request: MovieAskRequest): Promise<ApiResponse<MovieAsk>> {
    return httpClient.post<ApiResponse<MovieAsk>>("/movie-night/asks", request);
  },

  async decide(
    id: string,
    decision: "approve" | "decline",
  ): Promise<ApiResponse<MovieAsk>> {
    return httpClient.post<ApiResponse<MovieAsk>>(
      `/movie-night/asks/${encodeURIComponent(id)}/${decision}`,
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
