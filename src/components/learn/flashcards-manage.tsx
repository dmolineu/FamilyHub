import { Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useFamilyMembers } from "@/api";
import {
  useAddStarterDeck,
  useCreateFlashcardDeck,
  useDeleteFlashcardDeck,
  useFlashcardDecks,
  useFlashcardStarters,
} from "@/api/hooks/use-flashcards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FamilyMember, FlashcardDeck } from "@/lib/types";
import {
  FLASHCARD_SELECT_CLASS,
  FlashcardDeckEditor,
  parseCardLines,
} from "./flashcard-deck-editor";

function DeckRow({
  deck,
  owner,
  members,
}: {
  deck: FlashcardDeck;
  owner: string;
  members: FamilyMember[];
}) {
  const remove = useDeleteFlashcardDeck();
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  return (
    <li className="space-y-2">
      <div className="flex items-center gap-2 rounded-lg border p-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{deck.title}</p>
          <p className="text-sm text-muted-foreground">
            {owner} · {deck.cardCount} {deck.cardCount === 1 ? "card" : "cards"}
            {deck.pointsPerSession > 0 &&
              ` · ⭐ ${deck.pointsPerSession} a day`}
          </p>
        </div>
        <Button
          type="button"
          variant={editing ? "secondary" : "ghost"}
          size="icon"
          className="h-11 w-11"
          aria-label={`Edit ${deck.title}`}
          aria-expanded={editing}
          onClick={() => {
            setConfirming(false);
            setEditing(!editing);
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
              ? `Tap again to remove ${deck.title}`
              : `Remove ${deck.title}`
          }
          disabled={remove.isPending}
          onClick={() => {
            if (!confirming) {
              setConfirming(true);
              return;
            }
            remove.mutate(deck.id, { onSettled: () => setConfirming(false) });
          }}
        >
          {confirming ? (
            "Tap again"
          ) : (
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>
      {editing && (
        <FlashcardDeckEditor
          deck={deck}
          members={members}
          onClose={() => setEditing(false)}
        />
      )}
    </li>
  );
}

/**
 * Manage Learn → Flashcards (behind the parent lock): the decks (each opens its editor),
 * a starter deck in one tap, and a new deck typed as "front | back" lines. Each deck is for everyone or one
 * person, and earns its points once a day when that day's cards are done.
 */
export function FlashcardsManage() {
  const members = useFamilyMembers();
  const starters = useFlashcardStarters();
  const decks = useFlashcardDecks(null);
  const addStarter = useAddStarterDeck();
  const create = useCreateFlashcardDeck();

  const [starterKey, setStarterKey] = useState("");
  const [starterFor, setStarterFor] = useState("");
  const [title, setTitle] = useState("");
  const [deckFor, setDeckFor] = useState("");
  const [points, setPoints] = useState("5");
  const [lines, setLines] = useState("");
  const [error, setError] = useState("");

  const ownerName = (memberId: string | null) =>
    memberId
      ? (members.find((m) => m.id === memberId)?.name ?? "Someone")
      : "Everyone";

  const chosenStarter = starterKey || starters.data?.[0]?.key || "";

  const submitDeck = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const parsed = parseCardLines(lines);
    if ("badLine" in parsed) {
      setError(
        `Line ${parsed.badLine} isn't a card. Write each card as front | back.`,
      );
      return;
    }
    if (!title.trim()) {
      setError("Give the deck a name.");
      return;
    }
    const pointsValue = Math.max(0, Math.min(100, Number(points) || 0));
    create.mutate(
      {
        title: title.trim(),
        memberId: deckFor || null,
        pointsPerSession: pointsValue,
        cards: parsed.cards,
      },
      {
        onSuccess: () => {
          setTitle("");
          setLines("");
        },
        onError: (e) => setError(e.message || "The deck didn't save."),
      },
    );
  };

  const memberOptions = (
    <>
      <option value="">Everyone</option>
      {members.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </>
  );

  return (
    <section className="space-y-4" aria-label="Flashcard decks">
      <h3 className="text-base font-semibold">Flashcards</h3>

      <ul className="space-y-2">
        {(decks.data ?? []).map((deck) => (
          <DeckRow
            key={deck.id}
            deck={deck}
            owner={ownerName(deck.memberId)}
            members={members}
          />
        ))}
        {decks.isSuccess && (decks.data ?? []).length === 0 && (
          <li className="text-sm text-muted-foreground">No decks yet.</li>
        )}
      </ul>

      <div className="space-y-2 rounded-lg border p-3">
        <Label htmlFor="flashcard-starter">Starter deck</Label>
        <select
          id="flashcard-starter"
          className={FLASHCARD_SELECT_CLASS}
          value={chosenStarter}
          onChange={(e) => setStarterKey(e.target.value)}
        >
          {(starters.data ?? []).map((s) => (
            <option key={s.key} value={s.key}>
              {s.title} ({s.cardCount})
            </option>
          ))}
        </select>
        <Label htmlFor="flashcard-starter-for">Starter for</Label>
        <select
          id="flashcard-starter-for"
          className={FLASHCARD_SELECT_CLASS}
          value={starterFor}
          onChange={(e) => setStarterFor(e.target.value)}
        >
          {memberOptions}
        </select>
        <Button
          type="button"
          className="h-11 w-full"
          disabled={!chosenStarter || addStarter.isPending}
          onClick={() =>
            addStarter.mutate({
              key: chosenStarter,
              memberId: starterFor || null,
            })
          }
        >
          Add starter deck
        </Button>
      </div>

      <form className="space-y-2 rounded-lg border p-3" onSubmit={submitDeck}>
        <Label htmlFor="flashcard-title">Deck name</Label>
        <Input
          id="flashcard-title"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Label htmlFor="flashcard-for">For</Label>
        <select
          id="flashcard-for"
          className={FLASHCARD_SELECT_CLASS}
          value={deckFor}
          onChange={(e) => setDeckFor(e.target.value)}
        >
          {memberOptions}
        </select>
        <Label htmlFor="flashcard-points">Points for a day's practice</Label>
        <Input
          id="flashcard-points"
          type="number"
          min={0}
          max={100}
          value={points}
          onChange={(e) => setPoints(e.target.value)}
        />
        <Label htmlFor="flashcard-lines">
          Cards, one per line: front | back
        </Label>
        <textarea
          id="flashcard-lines"
          className="min-h-32 w-full rounded-lg border border-input bg-background p-3 text-[15px]"
          placeholder={"because | b-e-c-a-u-s-e\n7 × 8 | 56"}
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
          disabled={create.isPending}
        >
          Make deck
        </Button>
      </form>
    </section>
  );
}
