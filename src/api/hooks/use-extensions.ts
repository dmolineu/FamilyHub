import { useQuery } from "@tanstack/react-query";
import { extensionsService } from "@/api/services/extensions.service";
import type { ApiResponse, ExtensionFeed } from "@/lib/types";

export const extensionKeys = {
  all: ["extensions"] as const,
};

/**
 * Home-lab tiles and notices. The stream refetches on every push; the one-minute poll
 * is there so a tile drops off when it expires even if no script sends anything.
 */
export function useExtensionFeed() {
  return useQuery({
    queryKey: extensionKeys.all,
    queryFn: () => extensionsService.getFeed(),
    select: (response: ApiResponse<ExtensionFeed>) => response.data,
    refetchInterval: 60_000,
  });
}
