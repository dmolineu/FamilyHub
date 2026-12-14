import { httpClient } from "@/api/client";
import type { ApiResponse, ExtensionFeed } from "@/lib/types";

/** The wall's read of what home-lab scripts pushed through the extension API. */
export const extensionsService = {
  async getFeed(): Promise<ApiResponse<ExtensionFeed>> {
    return httpClient.get<ApiResponse<ExtensionFeed>>("/extensions");
  },
};
