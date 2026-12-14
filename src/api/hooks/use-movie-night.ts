import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { movieNightService } from "@/api/services/movie-night.service";
import type {
  ApiResponse,
  MovieNightFilter,
  MovieNightMovie,
} from "@/lib/types";

export const movieNightKeys = {
  all: ["movie-night"] as const,
  config: () => [...movieNightKeys.all, "config"] as const,
  movies: (filter: MovieNightFilter) =>
    [...movieNightKeys.all, "movies", filter] as const,
};

/** Whether Movie Night is set up; it rarely changes, so it is read once an hour. */
export function useMovieNightConfig() {
  return useQuery({
    queryKey: movieNightKeys.config(),
    queryFn: () => movieNightService.getConfig(),
    select: (response: ApiResponse<{ enabled: boolean }>) =>
      response.data.enabled,
    staleTime: 60 * 60_000,
  });
}

/** Movies matching tonight's filters. */
export function useMovieNightMovies(filter: MovieNightFilter) {
  return useQuery({
    queryKey: movieNightKeys.movies(filter),
    queryFn: () => movieNightService.getMovies(filter),
    select: (response: ApiResponse<MovieNightMovie[]>) => response.data,
    staleTime: 5 * 60_000,
  });
}

/** An object URL for a movie's poster, revoked when it goes away; null until loaded. */
export function useMoviePosterUrl(ratingKey: string | null): string | null {
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(
    null,
  );

  useEffect(() => {
    if (!ratingKey) return;
    let cancelled = false;
    let created: string | null = null;
    movieNightService.poster(ratingKey).then(
      (blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setLoaded({ key: ratingKey, url: created });
      },
      () => {
        // No poster: the tile shows the title instead.
      },
    );
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [ratingKey]);

  return loaded && loaded.key === ratingKey ? loaded.url : null;
}
