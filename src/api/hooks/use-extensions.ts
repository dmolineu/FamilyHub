import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiException } from "@/api/client";
import { extensionsService } from "@/api/services/extensions.service";
import { assertOnlineForWrite } from "@/lib/offline/read-only-guard";
import type { ApiResponse, ExtensionFeed, ExtensionTile } from "@/lib/types";

export const extensionKeys = {
  all: ["extensions"] as const,
  tiles: () => [...extensionKeys.all, "tiles"] as const,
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

/** Every current tile with whether the wall shows it (Settings, parent picker). */
export function useExtensionTiles() {
  return useQuery({
    queryKey: extensionKeys.tiles(),
    queryFn: () => extensionsService.getTiles(),
    select: (response: ApiResponse<ExtensionTile[]>) => response.data,
  });
}

/** A parent shows or hides one tile; the wall's strip and the picker both refresh. */
export function useSetExtensionTileVisible() {
  const queryClient = useQueryClient();
  return useMutation<
    void,
    ApiException,
    { source: string; key: string; visible: boolean }
  >({
    mutationFn: ({ source, key, visible }) => {
      assertOnlineForWrite();
      return extensionsService.setTileVisible(source, key, visible);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: extensionKeys.all }),
  });
}
