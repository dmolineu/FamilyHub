import { Check, Film, Search, X } from "lucide-react";
import { useState } from "react";
import { useFamilyMembers } from "@/api";
import {
  useMovieAsksEnabled,
  useMovieNightMovies,
  useMoviePosterUrl,
} from "@/api/hooks/use-movie-night";
import { useCreatePoll } from "@/api/hooks/use-phase4";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { MovieNightFilter, MovieNightMovie } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useParentGraceStore } from "@/stores";
import { MovieNightAsks } from "./movie-night-asks";

/** "Under 1 h 45": short enough for a school night. */
const SHORT_MINUTES = 105;
/** A family vote reads well with up to four choices. */
const MAX_CHOICES = 4;

function formatLength(minutes: number): string {
  if (minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

function describe(movie: MovieNightMovie): string {
  return [movie.title, movie.year, formatLength(movie.minutes)]
    .filter(Boolean)
    .join(", ");
}

/** Lower case with accents dropped, so "amelie" finds "Amélie". */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/**
 * True when every typed word appears somewhere in the title, in any order, so
 * "empire star" finds "Star Wars: The Empire Strikes Back".
 */
export function titleMatches(title: string, query: string): boolean {
  const folded = fold(title);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => folded.includes(word));
}

function FilterChip({
  label,
  on,
  onToggle,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={on ? "default" : "outline"}
      aria-pressed={on}
      onClick={onToggle}
    >
      {label}
    </Button>
  );
}

function MovieTile({
  movie,
  chosen,
  disabled,
  onToggle,
}: {
  movie: MovieNightMovie;
  chosen: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const poster = useMoviePosterUrl(movie.hasPoster ? movie.ratingKey : null);
  return (
    <li>
      <button
        type="button"
        aria-label={describe(movie)}
        aria-pressed={chosen}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          "relative flex w-full flex-col overflow-hidden rounded-xl border-2 bg-card text-left transition disabled:opacity-40",
          chosen ? "border-primary" : "border-transparent",
        )}
      >
        <div className="flex aspect-[2/3] w-full items-center justify-center bg-muted">
          {poster ? (
            <img src={poster} alt="" className="h-full w-full object-cover" />
          ) : (
            <Film className="h-8 w-8 text-muted-foreground" />
          )}
        </div>
        <div className="p-2">
          <p className="truncate text-sm font-semibold text-foreground">
            {movie.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {[movie.year, formatLength(movie.minutes), movie.contentRating]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {chosen && (
          <span className="absolute right-2 top-2 rounded-full bg-primary p-1 text-primary-foreground">
            <Check className="h-4 w-4" />
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * Pick tonight's movie: filter the family's Plex movies, tap two to four, and start a
 * family vote on them (it shows on Home like any poll). Once Seerr is set up, a second
 * tab asks for a movie the family doesn't have.
 */
export function MovieNightPicker({ onDone }: { onDone: () => void }) {
  const asksEnabled = useMovieAsksEnabled().data === true;
  const [asking, setAsking] = useState(false);
  const tabs = asksEnabled && (
    <div className="flex gap-2">
      <FilterChip
        label="Our movies"
        on={!asking}
        onToggle={() => setAsking(false)}
      />
      <FilterChip
        label="Ask for a new movie"
        on={asking}
        onToggle={() => setAsking(true)}
      />
    </div>
  );
  if (asksEnabled && asking) {
    return (
      <div className="flex flex-col gap-4">
        {tabs}
        <MovieNightAsks />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {tabs}
      <OurMovies onDone={onDone} />
    </div>
  );
}

/** The family's Plex movies, filtered, and the vote on two to four of them. */
function OurMovies({ onDone }: { onDone: () => void }) {
  const [filter, setFilter] = useState<MovieNightFilter>({
    maxMinutes: null,
    unwatched: false,
    holiday: false,
  });
  const [chosen, setChosen] = useState<MovieNightMovie[]>([]);
  // Narrows the list on this device only: the library is already loaded, and
  // the chosen movies live in `chosen`, so a search never drops a pick.
  const [query, setQuery] = useState("");
  const [showPinDialog, setShowPinDialog] = useState(false);
  const movies = useMovieNightMovies(filter);
  const shown = (movies.data ?? []).filter((m) => titleMatches(m.title, query));
  const createPoll = useCreatePoll();
  const familyMembers = useFamilyMembers();
  const grace = useParentGraceStore((s) => s.grace);
  const anyParentHasPin = familyMembers.some(
    (m) => (m.role ?? "PARENT") === "PARENT" && m.hasPin,
  );

  const toggle = (movie: MovieNightMovie) =>
    setChosen((current) =>
      current.some((m) => m.ratingKey === movie.ratingKey)
        ? current.filter((m) => m.ratingKey !== movie.ratingKey)
        : [...current, movie],
    );

  const submitVote = () =>
    createPoll.mutate(
      {
        question: "Movie night: which one?",
        options: chosen.map((m) => m.title),
      },
      { onSuccess: onDone },
    );

  const startVote = () => {
    if (anyParentHasPin && !grace) {
      setShowPinDialog(true);
      return;
    }
    submitVote();
  };

  const full = chosen.length >= MAX_CHOICES;
  let body: React.ReactNode;
  if (movies.isLoading) {
    body = <p className="text-sm text-muted-foreground">Loading movies…</p>;
  } else if (movies.isError) {
    body = (
      <p className="text-sm text-destructive">
        Plex didn't answer. Try again in a minute.
      </p>
    );
  } else if (!movies.data?.length) {
    body = (
      <p className="text-sm text-muted-foreground">
        No movies match. Try fewer filters.
      </p>
    );
  } else if (!shown.length) {
    body = (
      <p className="text-sm text-muted-foreground">
        No movies match “{query.trim()}”.
      </p>
    );
  } else {
    body = (
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3">
        {shown.map((movie) => {
          const isChosen = chosen.some((m) => m.ratingKey === movie.ratingKey);
          return (
            <MovieTile
              key={movie.ratingKey}
              movie={movie}
              chosen={isChosen}
              disabled={full && !isChosen}
              onToggle={() => toggle(movie)}
            />
          );
        })}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="text"
          aria-label="Search movies"
          placeholder="Search by title"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="px-9"
        />
        {query && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="absolute right-1 top-1/2 h-9 w-9 -translate-y-1/2"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <FilterChip
          label="Under 1 h 45"
          on={filter.maxMinutes !== null}
          onToggle={() =>
            setFilter((f) => ({
              ...f,
              maxMinutes: f.maxMinutes === null ? SHORT_MINUTES : null,
            }))
          }
        />
        <FilterChip
          label="Unwatched"
          on={filter.unwatched}
          onToggle={() => setFilter((f) => ({ ...f, unwatched: !f.unwatched }))}
        />
        <FilterChip
          label="Holiday"
          on={filter.holiday}
          onToggle={() => setFilter((f) => ({ ...f, holiday: !f.holiday }))}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Tap two to four movies, then start the vote.
      </p>
      <div className="max-h-[60vh] overflow-y-auto">{body}</div>
      <Button
        type="button"
        disabled={chosen.length < 2 || createPoll.isPending}
        onClick={startVote}
      >
        Start the vote ({chosen.length})
      </Button>
      <Dialog open={showPinDialog} onOpenChange={setShowPinDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Start movie night poll</DialogTitle>
            <DialogDescription>
              Enter a parent PIN to start a movie night vote.
            </DialogDescription>
          </DialogHeader>
          <ParentPinPad
            prompt="Who is starting the vote?"
            submitLabel="Start the vote"
            opensOnly
            onSubmit={async () => {
              setShowPinDialog(false);
              submitVote();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
