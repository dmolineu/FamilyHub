import { Film, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ApiException, useFamilyMembers } from "@/api";
import {
  useAskForMovie,
  useDecideMovieAsk,
  useMovieAsks,
  useSeerrPosterUrl,
  useSeerrSearch,
} from "@/api/hooks/use-movie-night";
import { ParentLock } from "@/components/settings/parent-lock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MovieAsk, SeerrMovie } from "@/lib/types";
import { useThemeStore } from "@/stores/theme-store";

function named(movie: { title: string; year: number | null }): string {
  return movie.year ? `${movie.title} (${movie.year})` : movie.title;
}

function problem(error: unknown, fallback: string): string {
  return error instanceof ApiException && error.message
    ? error.message
    : fallback;
}

/** What a found movie offers: an Ask button, or why there is none. */
function FoundMovie({
  movie,
  waiting,
  busy,
  onAsk,
}: {
  movie: SeerrMovie;
  waiting: boolean;
  busy: boolean;
  onAsk: () => void;
}) {
  const poster = useSeerrPosterUrl(movie.posterPath ?? null);
  let state: string | null = null;
  if (movie.status === "available") state = "On Plex already";
  else if (movie.status === "requested") state = "Asked for already";
  else if (waiting) state = "Waiting for a parent";
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2">
      <div className="flex aspect-[2/3] w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-muted">
        {poster ? (
          <img src={poster} alt="" className="h-full w-full object-cover" />
        ) : (
          <Film className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">{named(movie)}</p>
        {movie.overview && (
          <p className="line-clamp-2 text-xs text-muted-foreground">
            {movie.overview}
          </p>
        )}
      </div>
      {state ? (
        <span className="shrink-0 text-sm text-muted-foreground">{state}</span>
      ) : (
        <Button
          type="button"
          size="sm"
          className="min-h-11 shrink-0"
          aria-label={`Ask for ${movie.title}`}
          disabled={busy}
          onClick={onAsk}
        >
          Ask
        </Button>
      )}
    </li>
  );
}

/**
 * Ask for a movie the family doesn't have, through Seerr (user, 2026-12-14). A
 * parent who unlocked on this device in the last 5 minutes sends it straight to
 * Seerr; anyone else's ask waits here until a parent approves it with their PIN,
 * or declines it. The week's sent and declined asks stay listed, so a kid sees
 * what became of theirs.
 */
export function MovieNightAsks() {
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const found = useSeerrSearch(query);
  const asks = useMovieAsks();
  const askForMovie = useAskForMovie();
  const decide = useDecideMovieAsk();
  const members = useFamilyMembers();
  const askerId = useThemeStore((state) => state.person?.memberId ?? null);

  const all = asks.data ?? [];
  const waiting = all.filter((a) => a.status === "WAITING");
  const decided = all.filter((a) => a.status !== "WAITING");
  const nameOf = (id: string | null) =>
    members.find((m) => m.id === id)?.name ?? null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setQuery(typed.trim());
  };

  const ask = (movie: SeerrMovie) => {
    setNotice(null);
    askForMovie.mutate(
      {
        tmdbId: movie.tmdbId,
        title: movie.title,
        year: movie.year,
        askedByMemberId: askerId,
      },
      {
        onSuccess: (response) =>
          setNotice(
            response.data.status === "SENT"
              ? `Sent ${movie.title} to Seerr. It shows on Plex once it has downloaded.`
              : `Asked for ${movie.title}. A parent approves it with their PIN.`,
          ),
        onError: (error) =>
          setNotice(problem(error, `${movie.title} couldn't be asked for.`)),
      },
    );
  };

  const decideOn = (item: MovieAsk, decision: "approve" | "decline") => {
    setNotice(null);
    decide.mutate(
      { id: item.id, decision },
      {
        onSuccess: () =>
          setNotice(
            decision === "approve"
              ? `Sent ${item.title} to Seerr.`
              : `Declined ${item.title}.`,
          ),
        onError: (error) =>
          setNotice(problem(error, `${item.title} couldn't be decided.`)),
      },
    );
  };

  let results: React.ReactNode = null;
  if (query && found.isLoading) {
    results = <p className="text-sm text-muted-foreground">Searching…</p>;
  } else if (query && found.isError) {
    results = (
      <p className="text-sm text-destructive">
        Seerr didn't answer. Try again in a minute.
      </p>
    );
  } else if (query && found.data?.length === 0) {
    results = (
      <p className="text-sm text-muted-foreground">
        No movies match. Try other words.
      </p>
    );
  } else if (found.data?.length) {
    results = (
      <ul className="flex flex-col gap-2">
        {found.data.map((movie) => (
          <FoundMovie
            key={movie.tmdbId}
            movie={movie}
            waiting={waiting.some((a) => a.tmdbId === movie.tmdbId)}
            busy={askForMovie.isPending}
            onAsk={() => ask(movie)}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex items-end gap-2">
        <div className="flex-1">
          <Label htmlFor="movie-ask-query">Movie to look for</Label>
          <Input
            id="movie-ask-query"
            value={typed}
            maxLength={100}
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        <Button
          type="submit"
          className="min-h-11"
          disabled={typed.trim().length === 0}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          Search
        </Button>
      </form>

      {notice && (
        <p role="status" className="text-sm font-medium text-foreground">
          {notice}
        </p>
      )}

      <div className="max-h-[40vh] overflow-y-auto">{results}</div>

      {waiting.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Waiting for a parent
            </h3>
            {!deciding && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11"
                onClick={() => setDeciding(true)}
              >
                Decide ({waiting.length})
              </Button>
            )}
          </div>
          {deciding ? (
            <ParentLock
              isOpen={deciding}
              prompt="Who is deciding the movie asks?"
              onLock={() => setDeciding(false)}
            >
              <ul className="flex flex-col gap-2 pt-2">
                {waiting.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-sm text-foreground">
                      {named(item)}
                    </span>
                    <span className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-11"
                        aria-label={`Approve ${item.title}`}
                        disabled={decide.isPending}
                        onClick={() => decideOn(item, "approve")}
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-11"
                        aria-label={`Decline ${item.title}`}
                        disabled={decide.isPending}
                        onClick={() => decideOn(item, "decline")}
                      >
                        Decline
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </ParentLock>
          ) : (
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              {waiting.map((item) => {
                const asker = nameOf(item.askedByMemberId);
                return (
                  <li key={item.id}>
                    {asker ? `${named(item)}, asked by ${asker}` : named(item)}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {decided.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-foreground">This week</h3>
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
            {decided.map((item) => (
              <li key={item.id}>
                {`${named(item)}: ${item.status === "SENT" ? "sent to Seerr" : "declined"}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
