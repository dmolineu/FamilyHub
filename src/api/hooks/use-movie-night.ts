import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  type MovieNightConfig,
  movieNightService,
} from "@/api/services/movie-night.service";
import type {
  ApiResponse,
  MovieAsk,
  MovieAskRequest,
  MovieNightFilter,
  MovieNightMovie,
  SeerrMovie,
} from "@/lib/types";
import { alertKeys } from "./use-alerts";
import { choreKeys } from "./use-chores";

export const movieNightKeys = {
  all: ["movie-night"] as const,
  config: () => [...movieNightKeys.all, "config"] as const,
  movies: (filter: MovieNightFilter) =>
    [...movieNightKeys.all, "movies", filter] as const,
  /** The live stream's "movie-asks" topic refreshes these. */
  asks: () => [...movieNightKeys.all, "asks"] as const,
  search: (query: string) =>
    [...movieNightKeys.all, "asks", "search", query] as const,
};

const CONFIG_STALE_MS = 60 * 60_000;

/** Whether Movie Night is set up; it rarely changes, so it is read once an hour. */
export function useMovieNightConfig() {
  return useQuery({
    queryKey: movieNightKeys.config(),
    queryFn: () => movieNightService.getConfig(),
    select: (response: ApiResponse<MovieNightConfig>) => response.data.enabled,
    staleTime: CONFIG_STALE_MS,
  });
}

/** Whether asking Seerr for a new movie is set up (same call as the config). */
export function useMovieAsksEnabled() {
  return useQuery({
    queryKey: movieNightKeys.config(),
    queryFn: () => movieNightService.getConfig(),
    select: (response: ApiResponse<MovieNightConfig>) =>
      response.data.asksEnabled === true,
    staleTime: CONFIG_STALE_MS,
  });
}

/** Seerr's movies for the words; nothing is asked until there are some. */
export function useSeerrSearch(query: string) {
  return useQuery({
    queryKey: movieNightKeys.search(query),
    queryFn: () => movieNightService.searchSeerr(query),
    select: (response: ApiResponse<SeerrMovie[]>) => response.data,
    enabled: query.length > 0,
    staleTime: 60_000,
    retry: false,
  });
}

/** Waiting asks, then the week's sent and declined ones. */
export function useMovieAsks(enabled = true) {
  return useQuery({
    queryKey: movieNightKeys.asks(),
    queryFn: () => movieNightService.getAsks(),
    select: (response: ApiResponse<MovieAsk[]>) => response.data,
    enabled,
  });
}

/** Asks for a movie; the answer says whether it went to Seerr or waits. */
export function useAskForMovie() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: MovieAskRequest) => movieNightService.ask(request),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: movieNightKeys.asks() }),
  });
}

/** A parent approves (sends to Seerr) or declines a waiting ask. */
export function useDecideMovieAsk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      decision,
    }: {
      id: string;
      decision: "approve" | "decline";
    }) => movieNightService.decide(id, decision),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: choreKeys.approvals() });
      void queryClient.invalidateQueries({ queryKey: alertKeys.all });
      return queryClient.invalidateQueries({ queryKey: movieNightKeys.asks() });
    },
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

/** An object URL for a Plex movie's poster; null until loaded. */
export function useMoviePosterUrl(ratingKey: string | null): string | null {
  return useImageUrl(ratingKey, movieNightService.poster);
}

/** An object URL for the poster of a movie found in Seerr; null until loaded. */
export function useSeerrPosterUrl(posterPath: string | null): string | null {
  return useImageUrl(posterPath, movieNightService.seerrPoster);
}

/**
 * Loads an image the API only gives signed-in requests (an <img> can't send the
 * token) and makes an object URL of it, revoked when it goes away.
 *
 * @param key what to load, or null for nothing
 * @param load must be the same function every time, or it loads again
 */
function useImageUrl(
  key: string | null,
  load: (key: string) => Promise<Blob>,
): string | null {
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(
    null,
  );

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    let created: string | null = null;
    load(key).then(
      (blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setLoaded({ key, url: created });
      },
      () => {
        // No poster: a film icon shows instead.
      },
    );
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [key, load]);

  return loaded && loaded.key === key ? loaded.url : null;
}
