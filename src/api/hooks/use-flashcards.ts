import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiException } from "@/api/client";
import { choreKeys } from "@/api/hooks/use-chores";
import {
  type FlashcardDeckUpdate,
  type FlashcardSides,
  flashcardsService,
} from "@/api/services/flashcards.service";
import { assertOnlineForWrite } from "@/lib/offline/read-only-guard";
import type {
  ApiResponse,
  Flashcard,
  FlashcardDeck,
  FlashcardDeckInput,
  FlashcardRating,
  FlashcardReviewResult,
  FlashcardStarter,
} from "@/lib/types";

export const flashcardKeys = {
  all: ["learn", "flashcards"] as const,
  starters: () => [...flashcardKeys.all, "starters"] as const,
  decks: (memberId: string | null) =>
    [...flashcardKeys.all, "decks", memberId ?? "all"] as const,
  queue: (deckId: string, memberId: string) =>
    [...flashcardKeys.all, "queue", deckId, memberId] as const,
  cards: (deckId: string) => [...flashcardKeys.all, "cards", deckId] as const,
};

/** The starter decks on offer. */
export function useFlashcardStarters() {
  return useQuery({
    queryKey: flashcardKeys.starters(),
    queryFn: () => flashcardsService.getStarters(),
    select: (response: ApiResponse<FlashcardStarter[]>) => response.data,
    staleTime: 60 * 60 * 1000,
  });
}

/** Decks: with a member, theirs with today's counts; without, every deck (to manage). */
export function useFlashcardDecks(memberId: string | null, enabled = true) {
  return useQuery({
    queryKey: flashcardKeys.decks(memberId),
    queryFn: () => flashcardsService.getDecks(memberId ?? undefined),
    select: (response: ApiResponse<FlashcardDeck[]>) => response.data,
    enabled,
    staleTime: 15 * 1000,
  });
}

/** What a member practises next in a deck; refetched when it runs out. */
export function useFlashcardQueue(deckId: string, memberId: string) {
  return useQuery({
    queryKey: flashcardKeys.queue(deckId, memberId),
    queryFn: () => flashcardsService.getQueue(deckId, memberId),
    select: (response: ApiResponse<Flashcard[]>) => response.data,
    staleTime: 0,
  });
}

/** Every card in a deck, for the parent's editor. */
export function useFlashcardCards(deckId: string) {
  return useQuery({
    queryKey: flashcardKeys.cards(deckId),
    queryFn: () => flashcardsService.getCards(deckId),
    select: (response: ApiResponse<Flashcard[]>) => response.data,
  });
}

function invalidateAll(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: flashcardKeys.all });
}

/** A parent adds a starter deck. */
export function useAddStarterDeck() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<FlashcardDeck>,
    ApiException,
    { key: string; memberId: string | null }
  >({
    mutationFn: ({ key, memberId }) => {
      assertOnlineForWrite();
      return flashcardsService.addStarter(key, memberId);
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

/** A parent makes a deck. */
export function useCreateFlashcardDeck() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<FlashcardDeck>,
    ApiException,
    FlashcardDeckInput
  >({
    mutationFn: (deck) => {
      assertOnlineForWrite();
      return flashcardsService.createDeck(deck);
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

/** A parent removes a deck. */
export function useDeleteFlashcardDeck() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiException, string>({
    mutationFn: (id) => {
      assertOnlineForWrite();
      return flashcardsService.deleteDeck(id);
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

/** Records an answer; points and Learn minutes may change, so those refresh after. */
export function useReviewFlashcard() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<FlashcardReviewResult>,
    ApiException,
    {
      cardId: string;
      memberId: string;
      rating: FlashcardRating;
      elapsedMs: number;
    }
  >({
    mutationFn: ({ cardId, memberId, rating, elapsedMs }) => {
      assertOnlineForWrite();
      return flashcardsService.review(cardId, memberId, rating, elapsedMs);
    },
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ["learn", "today"] });
      if (response.data.pointsAwarded > 0) {
        void queryClient.invalidateQueries({ queryKey: choreKeys.points() });
      }
    },
  });
}

/** A parent changes a deck's name, owner or points. */
export function useUpdateFlashcardDeck() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<FlashcardDeck>,
    ApiException,
    { id: string; deck: FlashcardDeckUpdate }
  >({
    mutationFn: ({ id, deck }) => {
      assertOnlineForWrite();
      return flashcardsService.updateDeck(id, deck);
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

/** A parent adds one card to a deck. Counts and queues change, so everything refreshes. */
export function useAddFlashcard() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<Flashcard>,
    ApiException,
    { deckId: string; card: FlashcardSides }
  >({
    mutationFn: ({ deckId, card }) => {
      assertOnlineForWrite();
      return flashcardsService.addCard(deckId, card);
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

/** A parent fixes a card's front or back. */
export function useUpdateFlashcard() {
  const queryClient = useQueryClient();
  return useMutation<
    ApiResponse<Flashcard>,
    ApiException,
    { cardId: string; card: FlashcardSides }
  >({
    mutationFn: ({ cardId, card }) => {
      assertOnlineForWrite();
      return flashcardsService.updateCard(cardId, card);
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}

/** A parent removes a card. */
export function useDeleteFlashcard() {
  const queryClient = useQueryClient();
  return useMutation<void, ApiException, string>({
    mutationFn: (cardId) => {
      assertOnlineForWrite();
      return flashcardsService.deleteCard(cardId);
    },
    onSuccess: () => invalidateAll(queryClient),
  });
}
