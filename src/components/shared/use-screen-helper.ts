import { useEffect, useState } from "react";
import { hasScreenHelper } from "@/lib/games-agent";
import { useDisplayStore } from "@/stores/display-store";

/**
 * True on the wall screen when its Pi helper answers. Only the wall asks, so
 * phones and laptops never reach for a helper they don't have.
 *
 * @returns whether this screen can be turned off from the Hub
 */
export function useScreenHelper(): boolean {
  const isWall = useDisplayStore((state) => state.mode === "wall");
  const [present, setPresent] = useState(false);
  useEffect(() => {
    if (!isWall) {
      setPresent(false);
      return;
    }
    let live = true;
    hasScreenHelper().then((ok) => {
      if (live) setPresent(ok);
    });
    return () => {
      live = false;
    };
  }, [isWall]);
  return present;
}
