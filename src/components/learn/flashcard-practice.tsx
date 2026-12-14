import { useEffect, useRef, useState } from "react";
import {
  useFlashcardQueue,
  useReviewFlashcard,
} from "@/api/hooks/use-flashcards";
import { Button } from "@/components/ui/button";
import type { FlashcardDeck, FlashcardRating } from "@/lib/types";

const RATINGS: { rating: FlashcardRating; label: string; className: string }[] =
  [
    {
      rating: "AGAIN",
      label: "Again",
      className: "bg-red-600 text-white hover:bg-red-700",
    },
    {
      rating: "HARD",
      label: "Hard",
      className: "bg-amber-500 text-white hover:bg-amber-600",
    },
    {
      rating: "GOOD",
      label: "Good",
      className: "bg-green-600 text-white hover:bg-green-700",
    },
    {
      rating: "EASY",
      label: "Easy",
      className: "bg-blue-600 text-white hover:bg-blue-700",
    },
  ];

interface FlashcardPracticeProps {
  deck: FlashcardDeck;
  memberId: string;
}

/**
 * One sitting with a deck: the question, "Show answer", then Again / Hard / Good /
 * Easy. Each answer goes to the server, which schedules the card (FSRS) and says what's
 * left today; when nothing is left the screen says so, with any points earned. Cards
 * answered Again come back in the same sitting, so the queue is fetched again when the
 * cards on hand run out.
 */
export function FlashcardPractice({ deck, memberId }: FlashcardPracticeProps) {
  const queue = useFlashcardQueue(deck.id, memberId);
  const review = useReviewFlashcard();
  const [index, setIndex] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [done, setDone] = useState(false);
  const [points, setPoints] = useState(0);
  const [error, setError] = useState("");
  const shownAt = useRef(Date.now());

  const cards = queue.data ?? [];
  const card = cards[index];

  // Each card's time starts when it appears (also after the queue is fetched again).
  useEffect(() => {
    if (card) shownAt.current = Date.now();
  }, [card]);

  const answer = (rating: FlashcardRating) => {
    if (!card || review.isPending) return;
    setError("");
    review.mutate(
      {
        cardId: card.id,
        memberId,
        rating,
        elapsedMs: Math.max(0, Date.now() - shownAt.current),
      },
      {
        onSuccess: (response) => {
          const result = response.data;
          setPoints((total) => total + result.pointsAwarded);
          setShowBack(false);
          if (result.queueLeft === 0) {
            setDone(true);
          } else if (index + 1 < cards.length) {
            setIndex(index + 1);
          } else {
            setIndex(0);
            void queue.refetch();
          }
        },
        onError: (e) => setError(e.message || "That answer didn't save."),
      },
    );
  };

  if (done || (queue.isSuccess && cards.length === 0)) {
    return (
      <div className="space-y-2 py-6 text-center" role="status">
        <p className="text-3xl" aria-hidden="true">
          🎉
        </p>
        <p className="text-xl font-semibold">
          All done for today!
          {points > 0 && ` +${points} points`}
        </p>
        <p className="text-sm text-muted-foreground">
          These cards come back when it's time to practise them again.
        </p>
      </div>
    );
  }

  if (queue.isLoading || !card) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-56 flex-col items-center justify-center gap-4 rounded-2xl border bg-card p-6 text-center shadow-sm">
        <p className="text-4xl font-bold text-card-foreground">{card.front}</p>
        {showBack && (
          <p className="text-3xl text-primary" data-testid="flashcard-back">
            {card.back}
          </p>
        )}
      </div>
      {showBack ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RATINGS.map(({ rating, label, className }) => (
            <Button
              key={rating}
              type="button"
              className={`h-14 text-lg ${className}`}
              disabled={review.isPending}
              onClick={() => answer(rating)}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : (
        <Button
          type="button"
          className="h-14 text-lg"
          onClick={() => setShowBack(true)}
        >
          Show answer
        </Button>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
