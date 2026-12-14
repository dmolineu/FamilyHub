import { Clapperboard } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useMovieNightConfig } from "@/api/hooks/use-movie-night";
import { Button } from "@/components/ui/button";
import { ResponsiveFormDialog } from "@/components/ui/responsive-form-dialog";

// The picker (posters, filters) is only fetched when someone opens it.
const MovieNightPicker = lazy(() =>
  import("./movie-night-picker").then((m) => ({
    default: m.MovieNightPicker,
  })),
);

/**
 * Home's Movie Night corner: opens a picker of the family's Plex movies, and the
 * chosen few become a 1-tap family vote. Hidden until the server has Plex set up.
 */
export function MovieNightCard() {
  const { data: enabled } = useMovieNightConfig();
  const [open, setOpen] = useState(false);
  if (!enabled) return null;

  return (
    <section className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/90 p-3.5">
      <div className="flex items-center gap-2">
        <Clapperboard className="h-5 w-5 text-primary" />
        <h2 className="text-sm font-semibold text-foreground">Movie night</h2>
      </div>
      <Button type="button" size="sm" onClick={() => setOpen(true)}>
        Pick a movie
      </Button>
      <ResponsiveFormDialog
        open={open}
        onOpenChange={setOpen}
        title="Movie night"
        dialogClassName="max-w-4xl"
        titleClassName="text-xl"
      >
        {open && (
          <Suspense fallback={null}>
            <MovieNightPicker onDone={() => setOpen(false)} />
          </Suspense>
        )}
      </ResponsiveFormDialog>
    </section>
  );
}
