import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  GameBestScore,
  GameScoreResult,
  GameSession,
  GameSettings,
  GameSettingsUpdate,
  StartGameSessionRequest,
  SubmitGameScoreRequest,
} from "@/lib/types";

/**
 * Play time bought with points, and the family's best scores. Settings changes carry a
 * parent's PIN in the body.
 */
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

  /**
   * Ends a session early as its own player: since 2026-12-12 the API refuses (403)
   * anyone else without a parent's pass.
   */
  async end(id: string, memberId: string): Promise<void> {
    const params = new URLSearchParams({ memberId });
    await httpClient.post<void>(
      `/games/sessions/${id}/end?${params.toString()}`,
    );
  },

  async getScores(): Promise<ApiResponse<GameBestScore[]>> {
    return httpClient.get<ApiResponse<GameBestScore[]>>("/games/scores");
  },

  async submitScore({
    sessionId,
    game,
    score,
  }: SubmitGameScoreRequest): Promise<ApiResponse<GameScoreResult>> {
    return httpClient.post<ApiResponse<GameScoreResult>>(
      `/games/sessions/${sessionId}/scores`,
      { game, score },
    );
  },
};
