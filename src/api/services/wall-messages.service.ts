import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  SendWallMessageRequest,
  WallMessage,
} from "@/lib/types";

/** Messages for the wall: anyone in the family may send or dismiss one, no PIN. */
export const wallMessagesService = {
  async getActive(): Promise<ApiResponse<WallMessage[]>> {
    return httpClient.get<ApiResponse<WallMessage[]>>("/wall-messages");
  },

  async send(
    request: SendWallMessageRequest,
  ): Promise<ApiResponse<WallMessage>> {
    return httpClient.post<ApiResponse<WallMessage>>("/wall-messages", request);
  },

  async dismiss(id: string): Promise<void> {
    await httpClient.post<void>(`/wall-messages/${id}/dismiss`);
  },
};
