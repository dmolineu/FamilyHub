import { httpClient } from "@/api/client";
import type {
  ApiResponse,
  Flashcard,
  FlashcardDeck,
  FlashcardDeckInput,
  FlashcardRating,
  FlashcardReviewResult,
  FlashcardStarter,
} from "@/lib/types";

/** A deck's details as the editor saves them; memberId null makes it shared. */
export interface FlashcardDeckUpdate {
  title: string;
  subject: string | null;
  memberId: string | null;
  pointsPerSession: number;
}

/** One card's two sides, as typed. */
export interface FlashcardSides {
  front: string;
  back: string;
}

/**
 * Flashcards inside Learn. Deck changes need a parent's unlock, which the HTTP client
 * sends as X-Parent-Pass while it lasts; practising needs none.
 */
export const flashcardsService = {
  async getStarters(): Promise<ApiResponse<FlashcardStarter[]>> {
    return httpClient.get<ApiResponse<FlashcardStarter[]>>(
      "/learn/flashcards/starters",
    );
  },

  /** With a member: only the decks they practise, with their counts for today. */
  async getDecks(memberId?: string): Promise<ApiResponse<FlashcardDeck[]>> {
    const query = memberId ? `?memberId=${encodeURIComponent(memberId)}` : "";
    return httpClient.get<ApiResponse<FlashcardDeck[]>>(
      `/learn/flashcards/decks${query}`,
    );
  },

  async addStarter(
    key: string,
    memberId: string | null,
  ): Promise<ApiResponse<FlashcardDeck>> {
    return httpClient.post<ApiResponse<FlashcardDeck>>(
      "/learn/flashcards/decks/starter",
      { key, memberId },
    );
  },

  async createDeck(
    deck: FlashcardDeckInput,
  ): Promise<ApiResponse<FlashcardDeck>> {
    return httpClient.post<ApiResponse<FlashcardDeck>>(
      "/learn/flashcards/decks",
      deck,
    );
  },

  async updateDeck(
    id: string,
    deck: FlashcardDeckUpdate,
  ): Promise<ApiResponse<FlashcardDeck>> {
    return httpClient.put<ApiResponse<FlashcardDeck>>(
      `/learn/flashcards/decks/${id}`,
      deck,
    );
  },

  async deleteDeck(id: string): Promise<void> {
    return httpClient.delete<void>(`/learn/flashcards/decks/${id}`);
  },

  /** Every card in a deck, for editing. */
  async getCards(deckId: string): Promise<ApiResponse<Flashcard[]>> {
    return httpClient.get<ApiResponse<Flashcard[]>>(
      `/learn/flashcards/decks/${deckId}/cards`,
    );
  },

  async addCard(
    deckId: string,
    card: FlashcardSides,
  ): Promise<ApiResponse<Flashcard>> {
    return httpClient.post<ApiResponse<Flashcard>>(
      `/learn/flashcards/decks/${deckId}/cards`,
      card,
    );
  },

  async updateCard(
    cardId: string,
    card: FlashcardSides,
  ): Promise<ApiResponse<Flashcard>> {
    return httpClient.put<ApiResponse<Flashcard>>(
      `/learn/flashcards/cards/${cardId}`,
      card,
    );
  },

  async deleteCard(cardId: string): Promise<void> {
    return httpClient.delete<void>(`/learn/flashcards/cards/${cardId}`);
  },

  async getQueue(
    deckId: string,
    memberId: string,
  ): Promise<ApiResponse<Flashcard[]>> {
    return httpClient.get<ApiResponse<Flashcard[]>>(
      `/learn/flashcards/decks/${deckId}/queue?memberId=${encodeURIComponent(memberId)}`,
    );
  },

  async review(
    cardId: string,
    memberId: string,
    rating: FlashcardRating,
    elapsedMs: number,
  ): Promise<ApiResponse<FlashcardReviewResult>> {
    return httpClient.post<ApiResponse<FlashcardReviewResult>>(
      `/learn/flashcards/cards/${cardId}/review`,
      { memberId, rating, elapsedMs },
    );
  },
};
