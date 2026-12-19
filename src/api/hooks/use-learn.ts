import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiException } from "@/api/client";
import { learnService } from "@/api/services/learn.service";
import { assertOnlineForWrite } from "@/lib/offline/read-only-guard";
import type {
  ApiResponse,
  LearnSession,
  LearnSettings,
  LearnSettingsUpdate,
  LearnSite,
  LearnSiteInput,
  LearnToday,
  StartLearnSessionRequest,
} from "@/lib/types";

export const learnKeys = {
  all: ["learn"] as const,
  settings: () => [...learnKeys.all, "settings"] as const,
  sites: () => [...learnKeys.all, "sites"] as const,
  today: () => [...learnKeys.all, "today"] as const,
};

/** Free or paid, and the kids' daily limit. */
export function useLearnSettings() {
  return useQuery({
    queryKey: learnKeys.settings(),
    queryFn: () => learnService.getSettings(),
    select: (response: ApiResponse<LearnSettings>) => response.data,
    staleTime: 60 * 1000,
  });
}

/** The family's whole list, switched-off sites too; the screen filters by person. */
export function useLearnSites() {
  return useQuery({
    queryKey: learnKeys.sites(),
    queryFn: () => learnService.getSites(),
    select: (response: ApiResponse<LearnSite[]>) => response.data,
    staleTime: 60 * 1000,
  });
}

/** A parent changes Learn's settings. */
export function useUpdateLearnSettings() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<LearnSettings>,
    ApiException,
    LearnSettingsUpdate
  >({
    mutationFn: (update) => {
      assertOnlineForWrite();
      return learnService.updateSettings(update);
    },
    onSuccess: (response) => {
      queryClient.setQueryData(learnKeys.settings(), response);
    },
  });
}

function invalidateSites(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: learnKeys.sites() });
}

/** A parent adds a site. */
export function useAddLearnSite() {
  const queryClient = useQueryClient();
  return useMutation<ApiResponse<LearnSite>, ApiException, LearnSiteInput>({
    mutationFn: (site) => {
      assertOnlineForWrite();
      return learnService.addSite(site);
    },
    onSuccess: () => invalidateSites(queryClient),
  });
}

/** A parent changes a site (or switches it off). */
export function useUpdateLearnSite() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<LearnSite>,
    ApiException,
    { id: string; site: LearnSiteInput }
  >({
    mutationFn: ({ id, site }) => {
      assertOnlineForWrite();
      return learnService.updateSite(id, site);
    },
    onSuccess: () => invalidateSites(queryClient),
  });
}

/** A parent removes a site. */
export function useDeleteLearnSite() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiException, string>({
    mutationFn: (id) => {
      assertOnlineForWrite();
      return learnService.deleteSite(id);
    },
    onSuccess: () => invalidateSites(queryClient),
  });
}

/** Each member's Learn minutes today and their limit. */
export function useLearnToday(enabled = true) {
  return useQuery({
    queryKey: learnKeys.today(),
    queryFn: () => learnService.getToday(),
    select: (response: ApiResponse<LearnToday[]>) => response.data,
    enabled,
    staleTime: 15 * 1000,
    refetchOnMount: "always",
  });
}

/** Starts Learn time; today's minutes refresh. */
export function useStartLearnSession() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<LearnSession>,
    ApiException,
    StartLearnSessionRequest
  >({
    mutationFn: (request) => {
      assertOnlineForWrite();
      return learnService.startSession(request);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: learnKeys.today() }),
  });
}

/** Ends Learn time early as its own member; today's minutes refresh. */
export function useEndLearnSession() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiException, { id: string; memberId: string }>({
    mutationFn: ({ id, memberId }) => learnService.endSession(id, memberId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: learnKeys.today() }),
  });
}
