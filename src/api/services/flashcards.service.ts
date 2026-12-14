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

  async deleteDeck(id: string): Promise<void> {
    return httpClient.delete<void>(`/learn/flashcards/decks/${id}`);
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
