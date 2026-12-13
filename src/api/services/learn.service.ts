import { httpClient } from "@/api/client";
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

/**
 * Learn's site list and settings. Changes need a parent's unlock, which the HTTP client
 * sends as X-Parent-Pass while it lasts.
 */
export const learnService = {
  async getSettings(): Promise<ApiResponse<LearnSettings>> {
    return httpClient.get<ApiResponse<LearnSettings>>("/learn/settings");
  },

  async updateSettings(
    update: LearnSettingsUpdate,
  ): Promise<ApiResponse<LearnSettings>> {
    return httpClient.put<ApiResponse<LearnSettings>>(
      "/learn/settings",
      update,
    );
  },

  async getSites(): Promise<ApiResponse<LearnSite[]>> {
    return httpClient.get<ApiResponse<LearnSite[]>>("/learn/sites");
  },

  async addSite(site: LearnSiteInput): Promise<ApiResponse<LearnSite>> {
    return httpClient.post<ApiResponse<LearnSite>>("/learn/sites", site);
  },

  async updateSite(
    id: string,
    site: LearnSiteInput,
  ): Promise<ApiResponse<LearnSite>> {
    return httpClient.put<ApiResponse<LearnSite>>(`/learn/sites/${id}`, site);
  },

  async deleteSite(id: string): Promise<void> {
    await httpClient.delete<void>(`/learn/sites/${id}`);
  },

  /** Each member's minutes today and their limit. */
  async getToday(): Promise<ApiResponse<LearnToday[]>> {
    return httpClient.get<ApiResponse<LearnToday[]>>("/learn/today");
  },

  async startSession(
    request: StartLearnSessionRequest,
  ): Promise<ApiResponse<LearnSession>> {
    return httpClient.post<ApiResponse<LearnSession>>(
      "/learn/sessions",
      request,
    );
  },

  /** Ends a session early as its own member, so only the minutes used count. */
  async endSession(id: string, memberId: string): Promise<void> {
    const params = new URLSearchParams({ memberId });
    await httpClient.post<void>(
      `/learn/sessions/${id}/end?${params.toString()}`,
    );
  },
};
