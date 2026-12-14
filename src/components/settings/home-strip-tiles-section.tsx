import { useState } from "react";
import {
  useExtensionTiles,
  useSetExtensionTileVisible,
} from "@/api/hooks/use-extensions";
import { Switch } from "@/components/ui/switch";
import type { ExtensionTile } from "@/lib/types";

/** Friendly names for the sources the home-lab push sends; others show as sent. */
const SOURCE_LABELS: Record<string, string> = {
  plugs: "Smart plugs",
  pool: "Pool",
  ups: "UPS",
};

function sourceLabel(source: string) {
  return (
    SOURCE_LABELS[source] ?? source.charAt(0).toUpperCase() + source.slice(1)
  );
}

/**
 * Settings → Accounts (behind the parent PIN like all of Settings): which home-lab tiles
 * the wall's Home strip shows. Smart plugs arrive hidden, so a parent picks the few worth
 * a glance; a choice sticks while a plug is offline and applies again when it's back.
 */
export function HomeStripTilesSection() {
  const tiles = useExtensionTiles();
  const setVisible = useSetExtensionTileVisible();
  const [error, setError] = useState("");

  const bySource = new Map<string, ExtensionTile[]>();
  for (const tile of tiles.data ?? []) {
    const list = bySource.get(tile.source) ?? [];
    list.push(tile);
    bySource.set(tile.source, list);
  }

  const choose = (tile: ExtensionTile, visible: boolean) => {
    setError("");
    setVisible.mutate(
      { source: tile.source, key: tile.key, visible },
      {
        onError: () =>
          setError(`The choice for ${tile.title} didn't save. Try again.`),
      },
    );
  };

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Home strip tiles
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose which home-lab tiles show on Home. New smart plugs start
          hidden.
        </p>
      </div>
      {tiles.isSuccess && bySource.size === 0 && (
        <p className="text-sm text-muted-foreground">
          No home-lab tiles yet. They appear here once a home-lab script sends
          them.
        </p>
      )}
      {tiles.isError && (
        <p className="text-sm text-destructive" role="alert">
          The tiles didn't load.
        </p>
      )}
      {[...bySource.entries()].map(([source, list]) => (
        <fieldset
          key={source}
          className="min-w-0 space-y-1 rounded-xl border border-border bg-card p-3.5"
        >
          <legend className="px-1 text-xs font-semibold text-foreground">
            {sourceLabel(source)}
          </legend>
          {list.map((tile) => (
            <div
              key={tile.key}
              className="flex min-h-11 items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{tile.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {tile.value}
                </p>
              </div>
              <Switch
                aria-label={`Show ${tile.title} on Home`}
                checked={tile.visible}
                disabled={setVisible.isPending}
                onCheckedChange={(visible) => choose(tile, visible)}
              />
            </div>
          ))}
        </fieldset>
      ))}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
