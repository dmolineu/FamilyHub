import { Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import {
  useAddFlashcard,
  useDeleteFlashcard,
  useFlashcardCards,
  useUpdateFlashcard,
  useUpdateFlashcardDeck,
} from "@/api/hooks/use-flashcards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FamilyMember, Flashcard, FlashcardDeck } from "@/lib/types";

export const FLASHCARD_SELECT_CLASS =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-[15px]";

const TEXTAREA_CLASS =
  "min-h-32 w-full rounded-lg border border-input bg-background p-3 text-[15px]";

/** Above this many cards the editor offers a search box; a starter deck has 144. */
const FIND_FROM = 12;

/**
 * Parses "front | back", one card per line; blank lines are skipped.
 *
 * @returns the cards, or the first line number that isn't a card
 */
export function parseCardLines(
  text: string,
): { cards: { front: string; back: string }[] } | { badLine: number } {
  const cards: { front: string; back: string }[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const bar = line.indexOf("|");
    const front = bar < 0 ? "" : line.slice(0, bar).trim();
    const back = bar < 0 ? "" : line.slice(bar + 1).trim();
    if (!front || !back) return { badLine: i + 1 };
    cards.push({ front, back });
  }
  return { cards };
}

function DeckDetails({
  deck,
  members,
}: {
  deck: FlashcardDeck;
  members: FamilyMember[];
}) {
  const id = useId();
  const update = useUpdateFlashcardDeck();
  const [title, setTitle] = useState(deck.title);
  const [memberId, setMemberId] = useState(deck.memberId ?? "");
  const [points, setPoints] = useState(String(deck.pointsPerSession));
  const [message, setMessage] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    if (!title.trim()) {
      setMessage("Give the deck a name.");
      return;
    }
    update.mutate(
      {
        id: deck.id,
        deck: {
          title: title.trim(),
          // The editor has no subject field; send it back unchanged so it isn't cleared.
          subject: deck.subject,
          memberId: memberId || null,
          pointsPerSession: Math.max(0, Math.min(100, Number(points) || 0)),
        },
      },
      {
        onSuccess: () => setMessage("Saved."),
        onError: (e) => setMessage(e.message || "The deck didn't save."),
      },
    );
  };

  return (
    <form className="space-y-2" onSubmit={submit}>
      <Label htmlFor={`${id}-title`}>Deck name</Label>
      <Input
        id={`${id}-title`}
        value={title}
        maxLength={80}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Label htmlFor={`${id}-for`}>For</Label>
      <select
        id={`${id}-for`}
        className={FLASHCARD_SELECT_CLASS}
        value={memberId}
        onChange={(e) => setMemberId(e.target.value)}
      >
        <option value="">Everyone</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <Label htmlFor={`${id}-points`}>Points for a day's practice</Label>
      <Input
        id={`${id}-points`}
        type="number"
        min={0}
        max={100}
        value={points}
        onChange={(e) => setPoints(e.target.value)}
      />
      {message && (
        <p className="text-sm text-muted-foreground" role="status">
          {message}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={update.isPending}>
        Save deck
      </Button>
    </form>
  );
}

function CardRow({ card }: { card: Flashcard }) {
  const id = useId();
  const update = useUpdateFlashcard();
  const remove = useDeleteFlashcard();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [error, setError] = useState("");

  if (editing) {
    const save = (event: FormEvent) => {
      event.preventDefault();
      setError("");
      update.mutate(
        { cardId: card.id, card: { front: front.trim(), back: back.trim() } },
        {
          onSuccess: () => setEditing(false),
          onError: (e) => setError(e.message || "The card didn't save."),
        },
      );
    };
    return (
      <li className="rounded-lg border p-2">
        <form className="space-y-2" onSubmit={save}>
          <Label htmlFor={`${id}-front`}>Front</Label>
          <Input
            id={`${id}-front`}
            value={front}
            maxLength={200}
            onChange={(e) => setFront(e.target.value)}
          />
          <Label htmlFor={`${id}-back`}>Back</Label>
          <Input
            id={`${id}-back`}
            value={back}
            maxLength={400}
            onChange={(e) => setBack(e.target.value)}
          />
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="submit"
              className="h-11 flex-1"
              disabled={!front.trim() || !back.trim() || update.isPending}
            >
              Save card
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1"
              onClick={() => {
                setFront(card.front);
                setBack(card.back);
                setError("");
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-2 rounded-lg border p-2">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{card.front}</p>
        <p className="truncate text-sm text-muted-foreground">{card.back}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-11 w-11"
        aria-label={`Edit card ${card.front}`}
        onClick={() => {
          setConfirming(false);
          setEditing(true);
        }}
      >
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant={confirming ? "destructive" : "ghost"}
        size={confirming ? "default" : "icon"}
        className={confirming ? "h-11" : "h-11 w-11"}
        aria-label={
          confirming
            ? `Tap again to remove card ${card.front}`
            : `Remove card ${card.front}`
        }
        disabled={remove.isPending}
        onClick={() => {
          if (!confirming) {
            setConfirming(true);
            return;
          }
          remove.mutate(card.id, { onSettled: () => setConfirming(false) });
        }}
      >
        {confirming ? (
          "Tap again"
        ) : (
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        )}
      </Button>
    </li>
  );
}

function AddCards({ deckId }: { deckId: string }) {
  const id = useId();
  const add = useAddFlashcard();
  const [lines, setLines] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const parsed = parseCardLines(lines);
    if ("badLine" in parsed) {
      setError(
        `Line ${parsed.badLine} isn't a card. Write each card as front | back.`,
      );
      return;
    }
    if (parsed.cards.length === 0) return;
    setBusy(true);
    let added = 0;
    try {
      // One at a time and in order, so the deck keeps the order they were typed in
      // and a failure says exactly how far it got.
      for (const card of parsed.cards) {
        await add.mutateAsync({ deckId, card });
        added++;
      }
      setLines("");
    } catch (e) {
      const reason = e instanceof Error && e.message ? ` ${e.message}` : "";
      setError(
        `Added ${added} of ${parsed.cards.length}; the rest didn't save.${reason}`,
      );
      // Keep only the lines that didn't make it, so trying again adds no duplicates.
      setLines(
        parsed.cards
          .slice(added)
          .map((c) => `${c.front} | ${c.back}`)
          .join("\n"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="space-y-2" onSubmit={(e) => void submit(e)}>
      <Label htmlFor={`${id}-lines`}>
        New cards, one per line: front | back
      </Label>
      <textarea
        id={`${id}-lines`}
        className={TEXTAREA_CLASS}
        placeholder={"school | s-c-h-o-o-l\n9 × 6 | 54"}
        value={lines}
        onChange={(e) => setLines(e.target.value)}
      />
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <Button
        type="submit"
        className="h-11 w-full"
        disabled={busy || !lines.trim()}
      >
        Add cards
      </Button>
    </form>
  );
}

/**
 * Edits one deck (behind the parent lock, like the rest of Manage Learn): its name, who
 * it's for and its daily points; each card's front and back; removing cards; and adding
 * more as "front | back" lines. Big decks get a search box.
 */
export function FlashcardDeckEditor({
  deck,
  members,
  onClose,
}: {
  deck: FlashcardDeck;
  members: FamilyMember[];
  onClose: () => void;
}) {
  const id = useId();
  const cards = useFlashcardCards(deck.id);
  const [find, setFind] = useState("");

  const all = cards.data ?? [];
  const needle = find.trim().toLowerCase();
  const shown = needle
    ? all.filter(
        (c) =>
          c.front.toLowerCase().includes(needle) ||
          c.back.toLowerCase().includes(needle),
      )
    : all;

  return (
    <section
      className="space-y-4 rounded-lg border-2 border-primary/40 p-3"
      aria-label={`Edit ${deck.title}`}
    >
      <DeckDetails deck={deck} members={members} />

      <div className="space-y-2">
        <h4 className="text-sm font-semibold">
          Cards{cards.isSuccess && ` (${all.length})`}
        </h4>
        {all.length > FIND_FROM && (
          <>
            <Label htmlFor={`${id}-find`}>Find a card</Label>
            <Input
              id={`${id}-find`}
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          </>
        )}
        {cards.isError && (
          <p className="text-sm text-destructive" role="alert">
            The cards didn't load.
          </p>
        )}
        <ul className="space-y-2">
          {shown.map((card) => (
            <CardRow key={card.id} card={card} />
          ))}
          {cards.isSuccess && all.length === 0 && (
            <li className="text-sm text-muted-foreground">No cards yet.</li>
          )}
          {all.length > 0 && shown.length === 0 && (
            <li className="text-sm text-muted-foreground">
              No card matches “{find.trim()}”.
            </li>
          )}
        </ul>
      </div>

      <AddCards deckId={deck.id} />

      <Button
        type="button"
        variant="outline"
        className="h-11 w-full"
        onClick={onClose}
      >
        Done
      </Button>
    </section>
  );
}
