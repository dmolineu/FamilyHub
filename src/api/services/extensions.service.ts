import { httpClient } from "@/api/client";
import type { ApiResponse, ExtensionFeed, ExtensionTile } from "@/lib/types";

/** The wall's read of what home-lab scripts pushed through the extension API. */
export const extensionsService = {
  async getFeed(): Promise<ApiResponse<ExtensionFeed>> {
    return httpClient.get<ApiResponse<ExtensionFeed>>("/extensions");
  },

  /** Every current tile with whether the wall shows it, for the parent's picker. */
  async getTiles(): Promise<ApiResponse<ExtensionTile[]>> {
    return httpClient.get<ApiResponse<ExtensionTile[]>>("/extensions/tiles");
  },

  /** A parent shows or hides one tile; the HTTP client adds the parent unlock. */
  async setTileVisible(
    source: string,
    key: string,
    visible: boolean,
  ): Promise<void> {
    return httpClient.put<void>(
      `/extensions/tiles/${encodeURIComponent(source)}/${encodeURIComponent(key)}`,
      { visible },
    );
  },
};
