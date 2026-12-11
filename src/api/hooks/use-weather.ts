import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiException } from "@/api/client";
import { weatherService } from "@/api/services/weather.service";
import type {
  AddWeatherPlaceRequest,
  ApiResponse,
  ParentPinRequest,
  WeatherPlace,
} from "@/lib/types";
import { familyKeys } from "./family-storage";

export const weatherKeys = {
  all: ["weather"] as const,
  places: () => [...weatherKeys.all, "places"] as const,
  detail: (placeId: string | null) =>
    [...weatherKeys.all, "detail", placeId ?? "default"] as const,
};

const TEN_MINUTES = 10 * 60 * 1000;
const FIFTEEN_MINUTES = 15 * 60 * 1000;

/**
 * The family's forecast. Refetches on an interval because the wall display never
 * reloads; the server caches upstream calls, so this is cheap.
 */
export function useWeather() {
  return useQuery({
    queryKey: weatherKeys.all,
    queryFn: weatherService.getWeather,
    staleTime: TEN_MINUTES,
    refetchInterval: FIFTEEN_MINUTES,
  });
}

/** The Weather screen's places, the default first. */
export function useWeatherPlaces() {
  return useQuery({
    queryKey: weatherKeys.places(),
    queryFn: weatherService.places,
  });
}

/**
 * The Weather screen for one place (the default when `placeId` is null). Off
 * until `enabled`, so the screen asks only once it knows which place to show.
 */
export function useWeatherDetail(placeId: string | null, enabled = true) {
  return useQuery({
    queryKey: weatherKeys.detail(placeId),
    queryFn: () => weatherService.detail(placeId),
    enabled,
    staleTime: TEN_MINUTES,
    refetchInterval: FIFTEEN_MINUTES,
  });
}

/** Adds a place to track (a parent's PIN); with no default yet it becomes the default. */
export function useAddWeatherPlace() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<WeatherPlace>,
    ApiException,
    AddWeatherPlaceRequest
  >({
    mutationFn: (request) => weatherService.addPlace(request),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: weatherKeys.places() });
      // The first place a family adds becomes its default: Home follows it.
      if (response.data.isDefault) {
        queryClient.invalidateQueries({ queryKey: weatherKeys.all });
        queryClient.invalidateQueries({ queryKey: familyKeys.family() });
      }
    },
  });
}

/** Stops tracking a saved place (a parent's PIN). */
export function useRemoveWeatherPlace() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiException, { id: string } & ParentPinRequest>({
    mutationFn: ({ id, ...pin }) => weatherService.removePlace(id, pin),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: weatherKeys.places() }),
  });
}

/**
 * Makes a saved place the default (a parent's PIN). The default is the family's
 * own weather location, so the Home card, the screensaver and Settings follow it.
 */
export function useMakeDefaultWeatherPlace() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<WeatherPlace[]>,
    ApiException,
    { id: string } & ParentPinRequest
  >({
    mutationFn: ({ id, ...pin }) => weatherService.makeDefault(id, pin),
    onSuccess: (response) => {
      queryClient.setQueryData(weatherKeys.places(), response);
      queryClient.invalidateQueries({ queryKey: weatherKeys.all });
      queryClient.invalidateQueries({ queryKey: familyKeys.family() });
    },
  });
}
