import { type ReactNode, useState } from "react";
import { useFamilyMembers } from "@/api";
import { useFlashcardDecks } from "@/api/hooks/use-flashcards";
import { ResponsiveFormDialog } from "@/components/ui/responsive-form-dialog";
import type { FlashcardDeck } from "@/lib/types";
import { FlashcardPractice } from "./flashcard-practice";

const TILE_CLASS =
  "flex min-h-24 w-full flex-col items-start gap-1 rounded-2xl border bg-card p-4 text-left text-card-foreground shadow-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function status(deck: FlashcardDeck): string {
  const left = deck.dueCount + deck.newCount;
  if (left > 0) {
    const reward =
      deck.pointsPerSession > 0 && !deck.awardedToday
        ? ` · ⭐ ${deck.pointsPerSession}`
        : "";
    return `${left} to practise${reward}`;
  }
  return deck.awardedToday ? "Done today ✓" : "Nothing to practise today";
}

interface FlashcardsSectionProps {
  /** The person showing in the header; null asks who is practising. */
  personId: string | null;
}

/**
 * Learn → Flashcards (Phase 5): the decks this person practises, each with what's left
 * today and the points for finishing. Tapping a deck opens a practice sitting.
 */
export function FlashcardsSection({ personId }: FlashcardsSectionProps) {
  const members = useFamilyMembers();
  const [picked, setPicked] = useState<string | null>(null);
  const memberId = personId ?? picked;
  const decks = useFlashcardDecks(memberId, memberId !== null);
  const [practising, setPractising] = useState<FlashcardDeck | null>(null);
  const member = members.find((m) => m.id === memberId);

  let body: ReactNode;
  if (!memberId) {
    body = (
      <div className="space-y-2">
        <p className="text-muted-foreground">Who's practising?</p>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              className="min-h-11 rounded-full border bg-card px-4 text-base font-medium hover:bg-accent"
              onClick={() => setPicked(m.id)}
            >
              {m.name}
            </button>
          ))}
        </div>
      </div>
    );
  } else if (decks.isLoading) {
    body = <p className="text-sm text-muted-foreground">Loading…</p>;
  } else if ((decks.data ?? []).length === 0) {
    body = (
      <p className="text-muted-foreground">
        No flashcard decks yet{member ? ` for ${member.name}` : ""}. A parent
        can add some in Manage Learn.
      </p>
    );
  } else {
    body = (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(decks.data ?? []).map((deck) => (
          <button
            key={deck.id}
            type="button"
            className={TILE_CLASS}
            onClick={() => setPractising(deck)}
          >
            <span className="text-lg font-semibold">{deck.title}</span>
            <span className="text-sm text-muted-foreground">
              {status(deck)}
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <section className="space-y-3" aria-label="Flashcards">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Flashcards{member && !personId ? ` · ${member.name}` : ""}
      </h2>
      {body}
      <ResponsiveFormDialog
        open={practising !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPractising(null);
            void decks.refetch();
          }
        }}
        title={practising?.title ?? "Flashcards"}
        dialogClassName="max-w-xl"
        titleClassName="text-xl"
      >
        {practising && memberId && (
          <FlashcardPractice
            key={practising.id}
            deck={practising}
            memberId={memberId}
          />
        )}
      </ResponsiveFormDialog>
    </section>
  );
}
