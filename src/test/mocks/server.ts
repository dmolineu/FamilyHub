import { setupServer } from "msw/node";
import {
  API_BASE,
  getMockBirthdayContacts,
  getMockChoresBoard,
  getMockEvents,
  getMockFamily,
  getMockMealsBoard,
  getMockPhotos,
  getMockWeatherPlaces,
  handlers,
  resetMockAvatarPacks,
  resetMockBirthdayContacts,
  resetMockChoresBoard,
  resetMockEvents,
  resetMockFamily,
  resetMockInbox,
  resetMockLists,
  resetMockMealie,
  resetMockMeals,
  resetMockPhotos,
  resetMockRecipes,
  resetMockRewards,
  resetMockSports,
  resetMockThemePacks,
  resetMockUsers,
  resetMockWeather,
  seedMockAvatarPacks,
  seedMockBirthdayContacts,
  seedMockCategoryCatalog,
  seedMockChoresBoard,
  seedMockEvents,
  seedMockFamily,
  seedMockInbox,
  seedMockListPreferences,
  seedMockLists,
  seedMockMealie,
  seedMockMealsBoard,
  seedMockPhotoSource,
  seedMockPhotoStorage,
  seedMockPhotos,
  seedMockRecipes,
  seedMockRewardShop,
  seedMockSports,
  seedMockThemePacks,
  seedMockWeather,
  seedMockWeatherPlaces,
} from "./handlers";

/**
 * MSW server instance for Node.js (Vitest) tests.
 *
 * Usage:
 * ```typescript
 * import { server, seedMockEvents, resetMockEvents } from "@/test/mocks/server";
 *
 * beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
 * afterEach(() => {
 *   server.resetHandlers();
 *   resetMockEvents();
 * });
 * afterAll(() => server.close());
 *
 * it("displays events", () => {
 *   seedMockEvents([testEvent]);
 *   // test code...
 * });
 * ```
 *
 * Or use the helper:
 * ```typescript
 * import { setupMswServer, seedMockEvents } from "@/test/mocks/server";
 *
 * setupMswServer();
 *
 * it("displays events", () => {
 *   seedMockEvents([testEvent]);
 *   // test code...
 * });
 * ```
 */
export const server = setupServer(...handlers);

/**
 * Helper to set up MSW server lifecycle hooks in a describe block.
 * Automatically resets mock data between tests.
 */
export function setupMswServer() {
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterEach(() => {
    server.resetHandlers();
    resetMockChoresBoard();
    resetMockPhotos();
    resetMockInbox();
    resetMockEvents();
    resetMockFamily();
    resetMockLists();
    resetMockMeals();
    resetMockMealie();
    resetMockRecipes();
    resetMockAvatarPacks();
    resetMockBirthdayContacts();
    resetMockRewards();
    resetMockSports();
    resetMockThemePacks();
    resetMockUsers();
    resetMockWeather();
  });
  afterAll(() => server.close());
}

// Re-export mock data helpers and constants
export {
  API_BASE,
  getMockBirthdayContacts,
  getMockChoresBoard,
  getMockEvents,
  getMockFamily,
  getMockMealsBoard,
  getMockPhotos,
  getMockWeatherPlaces,
  resetMockAvatarPacks,
  resetMockBirthdayContacts,
  resetMockChoresBoard,
  resetMockEvents,
  resetMockFamily,
  resetMockLists,
  resetMockMealie,
  resetMockMeals,
  resetMockPhotos,
  resetMockRecipes,
  resetMockRewards,
  resetMockSports,
  resetMockThemePacks,
  resetMockUsers,
  seedMockAvatarPacks,
  seedMockBirthdayContacts,
  seedMockCategoryCatalog,
  seedMockChoresBoard,
  seedMockEvents,
  seedMockFamily,
  seedMockInbox,
  seedMockListPreferences,
  seedMockLists,
  seedMockMealie,
  seedMockMealsBoard,
  seedMockPhotoSource,
  seedMockPhotoStorage,
  seedMockPhotos,
  seedMockRecipes,
  seedMockRewardShop,
  seedMockSports,
  seedMockThemePacks,
  seedMockWeather,
  seedMockWeatherPlaces,
};
