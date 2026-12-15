import { useQuery } from "@tanstack/react-query";
import { Settings2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useFamilyMembers, useLearnSettings, useLearnSites } from "@/api";
import { FlashcardsSection } from "@/components/learn/flashcards-section";
import { LearnManage } from "@/components/learn/learn-manage";
import { LearnStart } from "@/components/learn/learn-start";
import { ParentLock } from "@/components/settings/parent-lock";
import { Button } from "@/components/ui/button";
import { ResponsiveFormDialog } from "@/components/ui/responsive-form-dialog";
import { hasScreenHelper } from "@/lib/games-agent";
import { groupByCategory, sitesForMember } from "@/lib/learn-sites";
import type { LearnSettings, LearnSite } from "@/lib/types";
import { useDisplayStore } from "@/stores/display-store";
import { useThemeStore } from "@/stores/theme-store";

const TILE_CLASS =
  "flex min-h-24 w-full items-center gap-3 rounded-2xl border bg-card p-4 text-left text-lg font-semibold text-card-foreground shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** "Free · 30 minutes a day for kids", or Learn's own price when it costs points. */
function summary(settings: LearnSettings): string {
  const price = settings.costsPoints
    ? `${settings.pointsPerBlock} ${settings.pointsPerBlock === 1 ? "point" : "points"} per ${settings.blockMinutes} minutes`
    : "Free";
  const limit = settings.dailyCapEnabled
    ? `${settings.dailyCapMinutes} minutes a day for kids`
    : "no daily limit";
  return `${price} · ${limit}`;
}

function TileFace({ site }: { site: LearnSite }) {
  return (
    <>
      <span className="text-4xl" aria-hidden="true">
        {site.icon ?? "🌐"}
      </span>
      <span>{site.title}</span>
    </>
  );
}

/**
 * Learn (plan PLAN-2026-12-13-learn-sites.md): big tiles for the fun and educational
 * sites a parent picked, filtered to the person showing in the header. On a phone or
 * laptop a tile opens the site in a new tab. The wall screen's kiosk window has no tabs
 * and no way back from another site, so there a tile asks who is learning and the
 * wall's screen helper opens the site in its own window, kept to that site, timed, and
 * closed from the bar the helper shows on the right (or by holding the top-right corner). Without the helper the tiles only
 * say where to open them. The list and settings are managed here behind the parent
 * lock, like Sports' teams.
 */
export function LearnView() {
  const sitesQuery = useLearnSites();
  const settingsQuery = useLearnSettings();
  const members = useFamilyMembers();
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const isWall = useDisplayStore((s) => s.mode === "wall");
  const [managing, setManaging] = useState(false);
  const [wallNote, setWallNote] = useState(false);
  const [starting, setStarting] = useState<LearnSite | null>(null);
  const helper = useQuery({
    queryKey: ["games-agent", "present"],
    queryFn: hasScreenHelper,
    enabled: isWall,
    staleTime: 60_000,
  });

  const settings = settingsQuery.data;
  const allSites = sitesQuery.data ?? [];
  const shown = sitesForMember(allSites, personId);
  const person = members.find((member) => member.id === personId);

  let body: ReactNode;
  if (sitesQuery.isLoading || settingsQuery.isLoading) {
    body = <p className="text-sm text-muted-foreground">Loading…</p>;
  } else if (settings && !settings.enabled) {
    body = (
      <p className="text-muted-foreground">
        Learn is switched off. A parent can switch it on in Manage Learn.
      </p>
    );
  } else if (allSites.length === 0) {
    body = (
      <p className="text-muted-foreground">
        No Learn sites yet. Tap Manage Learn to add some.
      </p>
    );
  } else if (shown.length === 0) {
    body = (
      <p className="text-muted-foreground">
        Nothing on {person?.name ?? "this"}'s Learn list yet.
      </p>
    );
  } else {
    body = groupByCategory(shown).map((group) => (
      <section key={group.category} className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {group.category}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {group.sites.map((site) =>
            isWall ? (
              <button
                key={site.id}
                type="button"
                className={TILE_CLASS}
                onClick={() =>
                  helper.data ? setStarting(site) : setWallNote(true)
                }
              >
                <TileFace site={site} />
              </button>
            ) : (
              <a
                key={site.id}
                href={site.url}
                target="_blank"
                rel="noopener noreferrer"
                className={TILE_CLASS}
              >
                <TileFace site={site} />
              </a>
            ),
          )}
        </div>
      </section>
    ));
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2">
          {settings?.enabled && (
            <p className="text-sm text-muted-foreground">{summary(settings)}</p>
          )}
          <Button
            type="button"
            variant="outline"
            className="ml-auto h-11 gap-2"
            onClick={() => setManaging(true)}
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Manage Learn
          </Button>
        </div>

        {wallNote && (
          <p
            role="status"
            className="rounded-lg bg-muted px-3 py-2 text-sm text-foreground"
          >
            Sites can't open on the wall screen yet. For now, open Learn sites
            on a tablet or laptop.
          </p>
        )}

        {body}

        {/* Flashcards (Phase 5): practice needs no site list, only Learn switched on. */}
        {settings?.enabled && <FlashcardsSection personId={personId} />}
      </div>

      <ResponsiveFormDialog
        open={starting !== null}
        onOpenChange={(open) => !open && setStarting(null)}
        title={starting?.title ?? "Learn"}
        dialogClassName="max-w-lg"
        titleClassName="text-xl"
      >
        {starting && (
          <LearnStart key={starting.id} site={starting} personId={personId} />
        )}
      </ResponsiveFormDialog>

      <ResponsiveFormDialog
        open={managing}
        onOpenChange={setManaging}
        title="Manage Learn"
        initialHeight="full"
        dialogClassName="max-w-lg"
        titleClassName="text-xl"
      >
        <ParentLock
          isOpen={managing}
          prompt="Who is changing Learn?"
          onLock={() => setManaging(false)}
        >
          <LearnManage />
        </ParentLock>
      </ResponsiveFormDialog>
    </div>
  );
}
