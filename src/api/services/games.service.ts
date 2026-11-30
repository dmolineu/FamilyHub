import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  GameSession,
  GameSettings,
  GameSettingsUpdate,
  StartGameSessionRequest,
} from "@/lib/types";

/** Play time bought with points; settings changes carry a parent's PIN in the body. */
export const gamesService = {
  async getSettings(): Promise<ApiResponse<GameSettings>> {
    return httpClient.get<ApiResponse<GameSettings>>("/games/settings");
  },

  async updateSettings(
    request: GameSettingsUpdate,
  ): Promise<ApiResponse<GameSettings>> {
    return httpClient.put<ApiResponse<GameSettings>>(
      "/games/settings",
      request,
    );
  },

  async getActive(): Promise<ApiResponse<GameSession[]>> {
    return httpClient.get<ApiResponse<GameSession[]>>("/games/sessions/active");
  },

  async start(
    request: StartGameSessionRequest,
  ): Promise<ApiResponse<GameSession>> {
    return httpClient.post<ApiResponse<GameSession>>(
      "/games/sessions",
      request,
    );
  },

  async end(id: string): Promise<void> {
    await httpClient.post<void>(`/games/sessions/${id}/end`);
  },
};
