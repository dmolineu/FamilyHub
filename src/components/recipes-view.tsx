import { useEffect, useMemo, useState } from "react";
import { useMealieConfig, useRecipe, useRecipes, useUpdateRecipe } from "@/api";
import { AddIngredientsContainer } from "@/components/meals/add-ingredients-container";
import { boardForRecipe } from "@/components/meals/meal-ingredient-extraction";
import { MealsModeToggle } from "@/components/meals/meals-mode-toggle";
import { RecipeCreateSheet } from "@/components/recipes/recipe-create-sheet";
import { RecipeDetailView } from "@/components/recipes/recipe-detail-view";
import { RecipeEditSheet } from "@/components/recipes/recipe-edit-sheet";
import {
  RecipeFilterBar,
  type RecipeTagFilterOption,
} from "@/components/recipes/recipe-filter-bar";
import { RecipeLibraryCard } from "@/components/recipes/recipe-library-card";
import { RecipePacksSheet } from "@/components/recipes/recipe-packs-sheet";
import {
  FloatingActionButton,
  MOBILE_FAB_SCROLL_PADDING,
  OfflineUnavailable,
  ScreenTransition,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useBackHandler, useIsMobile } from "@/hooks";
import { formatRecipeTag } from "@/lib/recipe-tags";
import { formatLocalDate, getWeekStartSunday } from "@/lib/time-utils";
import type { RecipeSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAppStore, useMealieStore } from "@/stores";

function normalizeValue(value: string) {
  return value.trim().toLowerCase();
}

function matchesSearch(recipe: RecipeSummary, query: string) {
  if (!query) return true;

  const normalizedTitle = normalizeValue(recipe.title);
  const normalizedTags = recipe.tags.map(formatRecipeTag);

  return (
    normalizedTitle.includes(query) ||
    normalizedTags.some((tag) => tag.includes(query))
  );
}

function compareByRecency(left: RecipeSummary, right: RecipeSummary) {
  // updatedAt is a zero-padded ISO timestamp, so a lexicographic compare is
  // chronological; sort descending so most-recently-updated comes first.
  return right.updatedAt.localeCompare(left.updatedAt);
}

function compareByFavorite(left: RecipeSummary, right: RecipeSummary) {
  if (left.favorite === right.favorite) return 0;
  return left.favorite ? -1 : 1;
}

/**
 * Default library browse is ordered by recent activity (spec acceptance
 * criterion). Favorites are only prioritized when searching, matching the
 * spec's "favorites surface higher in pickers and search" rule.
 */
function sortRecipes(recipes: RecipeSummary[], isSearching: boolean) {
  return [...recipes].sort((left, right) => {
    if (isSearching) {
      const byFavorite = compareByFavorite(left, right);
      if (byFavorite !== 0) return byFavorite;

      const byRecency = compareByRecency(left, right);
      if (byRecency !== 0) return byRecency;

      return left.title.localeCompare(right.title);
    }

    const byRecency = compareByRecency(left, right);
    if (byRecency !== 0) return byRecency;

    const byFavorite = compareByFavorite(left, right);
    if (byFavorite !== 0) return byFavorite;

    return left.title.localeCompare(right.title);
  });
}

export function RecipesView() {
  // Mealie on this screen is parents only (PIN), as decided 2026-11-30.
  const mealieConfig = useMealieConfig();
  const mealieWebUrl = mealieConfig.data?.data.enabled
    ? mealieConfig.data.data.webUrl
    : null;
  const mealieRecipePrefix = mealieConfig.data?.data.enabled
    ? mealieConfig.data.data.recipeUrlPrefix
    : null;
  const mealieEnabled = Boolean(mealieWebUrl);
  const openMealie = useMealieStore((state) => state.open);
  const isMobile = useIsMobile();
  const { data, error, isLoading, isError, refetch, isRefetching } =
    useRecipes();
  const recipeCreationDraft = useAppStore((state) => state.recipeCreationDraft);
  const consumeRecipeCreationDraft = useAppStore(
    (state) => state.consumeRecipeCreationDraft,
  );
  const startMealPlacementFromRecipe = useAppStore(
    (state) => state.startMealPlacementFromRecipe,
  );
  const [isCreateSheetOpen, setIsCreateSheetOpen] = useState(false);
  const [isPacksSheetOpen, setIsPacksSheetOpen] = useState(false);
  const [isEditSheetOpen, setIsEditSheetOpen] = useState(false);
  const [isAddToListOpen, setIsAddToListOpen] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [searchValue, setSearchValue] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [hasOpenedRecipeDraft, setHasOpenedRecipeDraft] = useState(false);
  const selectedRecipe = useRecipe(selectedRecipeId);
  useBackHandler(selectedRecipeId !== null, () => setSelectedRecipeId(null));

  const recipes = data?.data ?? [];
  const searchQuery = normalizeValue(searchValue);
  const selectedRecipeData = selectedRecipe.data?.data ?? null;
  // One board per recipe: the ingredients sheet resets its review whenever the
  // board it gets changes, so a fresh object on every render would wipe picks.
  const recipeBoard = useMemo(
    () => (selectedRecipeData ? boardForRecipe(selectedRecipeData) : null),
    [selectedRecipeData],
  );
  const updateSelectedRecipe = useUpdateRecipe(selectedRecipeId ?? "none");
  const showDesktopLibraryFilters =
    !isMobile &&
    selectedRecipeId === null &&
    !isLoading &&
    !isError &&
    data !== undefined;

  const availableTags = useMemo(() => {
    const tagMap = new Map<string, RecipeTagFilterOption>();

    for (const tag of recipes.flatMap((recipe) => recipe.tags)) {
      const normalizedTag = formatRecipeTag(tag);
      if (!normalizedTag) continue;
      tagMap.set(normalizedTag, {
        label: normalizedTag,
        value: normalizedTag,
      });
    }

    return [...tagMap.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [recipes]);

  const filteredRecipes = useMemo(() => {
    const visibleRecipes = recipes.filter((recipe) => {
      const matchesFavorites = !favoritesOnly || recipe.favorite;
      const matchesTag =
        selectedTag === null ||
        recipe.tags.some((tag) => formatRecipeTag(tag) === selectedTag);

      return (
        matchesFavorites && matchesTag && matchesSearch(recipe, searchQuery)
      );
    });

    return sortRecipes(visibleRecipes, searchQuery.length > 0);
  }, [favoritesOnly, recipes, searchQuery, selectedTag]);

  useEffect(() => {
    if (!recipeCreationDraft) {
      setHasOpenedRecipeDraft(false);
      return;
    }

    if (!hasOpenedRecipeDraft) {
      setSelectedRecipeId(null);
      setIsEditSheetOpen(false);
      setIsCreateSheetOpen(true);
      setHasOpenedRecipeDraft(true);
    }
  }, [hasOpenedRecipeDraft, recipeCreationDraft]);

  const createSheetMode = "choices";
  const createSheetDefaultValues = recipeCreationDraft
    ? { title: recipeCreationDraft.typedTitle }
    : undefined;

  return (
    <section
      className="flex-1 overflow-y-auto p-4 sm:p-6"
      style={{
        paddingBottom: isMobile ? MOBILE_FAB_SCROLL_PADDING : undefined,
      }}
    >
      <div
        data-testid="recipes-view-container"
        className={cn(
          "mx-auto flex w-full max-w-3xl flex-col gap-4",
          selectedRecipeId === null && "lg:max-w-[1200px]",
        )}
      >
        {isMobile && selectedRecipeId === null ? (
          // Phones have no toolbar; Open Mealie is the floating button there.
          <div className="flex justify-end">
            <MealsModeToggle current="recipes" />
          </div>
        ) : null}
        {!isMobile && (
          <div
            data-testid="recipes-desktop-toolbar"
            className={cn(
              "flex flex-wrap items-start justify-between gap-3",
              selectedRecipeId === null && "lg:flex-nowrap lg:items-center",
            )}
          >
            <div className="min-w-0 shrink-0">
              <h1 className="text-2xl font-semibold text-foreground">
                Recipes
              </h1>
              <p
                className={cn(
                  "text-sm text-muted-foreground",
                  selectedRecipeId === null && "lg:hidden",
                )}
              >
                Save family favorites and discover what to cook next.
              </p>
            </div>
            {showDesktopLibraryFilters ? (
              <RecipeFilterBar
                availableTags={availableTags}
                favoritesOnly={favoritesOnly}
                onFavoritesOnlyChange={setFavoritesOnly}
                onSearchChange={setSearchValue}
                onTagChange={setSelectedTag}
                searchValue={searchValue}
                selectedTag={selectedTag}
                className="w-full lg:w-auto"
              />
            ) : null}
            {selectedRecipeId === null ? (
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {/* Recipes lives inside Meals (user, 2026-12-13): the toggle sits just
                    left of Open Mealie (or Add recipe without Mealie). */}
                <MealsModeToggle current="recipes" />
                {mealieWebUrl ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => openMealie(mealieWebUrl, { needsPin: true })}
                  >
                    Open Mealie
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="min-h-11"
                    onClick={() => setIsCreateSheetOpen(true)}
                  >
                    Add recipe
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        )}

        <ScreenTransition
          token={selectedRecipeId ?? "__list__"}
          mode="slide"
          direction={selectedRecipeId ? "forward" : "back"}
        >
          {selectedRecipeId !== null ? (
            selectedRecipeData ? (
              <RecipeDetailView
                recipe={selectedRecipeData}
                isUpdatingFavorite={updateSelectedRecipe.isPending}
                onAddToMeals={() => {
                  startMealPlacementFromRecipe({
                    recipeId: selectedRecipeData.id,
                    requestedAtWeekStartDate: formatLocalDate(
                      getWeekStartSunday(new Date()),
                    ),
                    source: { kind: "recipes-library" },
                  });
                }}
                onAddToList={() => setIsAddToListOpen(true)}
                onBack={() => {
                  setIsEditSheetOpen(false);
                  setIsAddToListOpen(false);
                  setSelectedRecipeId(null);
                }}
                onEdit={
                  mealieEnabled ? undefined : () => setIsEditSheetOpen(true)
                }
                onOpenInMealie={
                  mealieWebUrl
                    ? () => {
                        const targetUrl =
                          mealieRecipePrefix && selectedRecipeData.mealieSlug
                            ? mealieRecipePrefix + selectedRecipeData.mealieSlug
                            : mealieWebUrl;
                        openMealie(targetUrl, { needsPin: true });
                      }
                    : undefined
                }
                onToggleFavorite={
                  mealieEnabled
                    ? undefined
                    : () => {
                        updateSelectedRecipe.mutate({
                          favorite: !selectedRecipeData.favorite,
                        });
                      }
                }
              />
            ) : selectedRecipe.isLoading ? (
              <p className="text-sm font-medium text-muted-foreground">
                Loading recipe...
              </p>
            ) : selectedRecipe.isError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <h2 className="text-base font-semibold text-foreground">
                  Recipe could not be loaded
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedRecipe.error instanceof Error
                    ? selectedRecipe.error.message
                    : "Try again in a moment."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedRecipeId(null)}
                  >
                    Back to recipes
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={selectedRecipe.isRefetching}
                    onClick={() => {
                      void selectedRecipe.refetch();
                    }}
                  >
                    Retry
                  </Button>
                </div>
              </div>
            ) : null
          ) : isLoading ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-muted-foreground">
                Loading recipes...
              </p>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3 min-[1440px]:grid-cols-4!">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={`recipe-loading-${index}`}
                    className="flex flex-row gap-3 overflow-hidden rounded-lg border border-border bg-card p-3 md:flex-col md:gap-0 md:p-0"
                  >
                    <div className="size-24 shrink-0 animate-pulse rounded-lg bg-muted md:size-auto md:aspect-[4/3] md:w-full md:rounded-none" />
                    <div className="flex min-w-0 flex-1 flex-col justify-center space-y-3 md:p-4">
                      <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
                      <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : isError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
              <h2 className="text-base font-semibold text-foreground">
                Recipes could not be loaded
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {error instanceof Error
                  ? error.message
                  : "Try again in a moment."}
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-3"
                onClick={() => {
                  void refetch();
                }}
                disabled={isRefetching}
              >
                Retry
              </Button>
            </div>
          ) : !data ? (
            // Offline + never loaded: paused query, no data and no error.
            <OfflineUnavailable label="recipes" />
          ) : (
            <>
              {isMobile ? (
                <RecipeFilterBar
                  availableTags={availableTags}
                  favoritesOnly={favoritesOnly}
                  onFavoritesOnlyChange={setFavoritesOnly}
                  onSearchChange={setSearchValue}
                  onTagChange={setSelectedTag}
                  searchValue={searchValue}
                  selectedTag={selectedTag}
                />
              ) : null}

              {recipes.length === 0 ? (
                <div className="mx-auto w-full max-w-xl rounded-lg border border-dashed border-border bg-card p-6 text-center">
                  <h2 className="text-lg font-semibold text-foreground">
                    No recipes yet
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Add your first recipe to get started.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    {mealieWebUrl ? (
                      <Button
                        type="button"
                        onClick={() =>
                          openMealie(mealieWebUrl, { needsPin: true })
                        }
                      >
                        Open Mealie
                      </Button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          onClick={() => setIsCreateSheetOpen(true)}
                        >
                          Add your first recipe
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setIsPacksSheetOpen(true)}
                        >
                          Browse recipe packs
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ) : filteredRecipes.length === 0 ? (
                <div className="mx-auto w-full max-w-xl rounded-lg border border-dashed border-border bg-card p-6 text-center">
                  <h2 className="text-lg font-semibold text-foreground">
                    No recipes match those filters
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Try a different search or clear a filter chip.
                  </p>
                </div>
              ) : (
                <div
                  data-testid="recipe-library-grid"
                  className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3 min-[1440px]:grid-cols-4!"
                >
                  {filteredRecipes.map((recipe) => (
                    <div key={recipe.id} className={cn("min-w-0")}>
                      <RecipeLibraryCard
                        recipe={recipe}
                        onSelect={(recipeId) => setSelectedRecipeId(recipeId)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </ScreenTransition>

        <RecipePacksSheet
          isOpen={isPacksSheetOpen}
          onClose={() => setIsPacksSheetOpen(false)}
        />

        <RecipeCreateSheet
          defaultMode={createSheetMode}
          defaultValues={createSheetDefaultValues}
          isOpen={isCreateSheetOpen}
          onCancel={
            recipeCreationDraft
              ? () => {
                  consumeRecipeCreationDraft();
                  setIsCreateSheetOpen(false);
                  setHasOpenedRecipeDraft(false);
                }
              : undefined
          }
          onOpenChange={setIsCreateSheetOpen}
          onOpenRecipePacks={() => {
            setIsCreateSheetOpen(false);
            setIsPacksSheetOpen(true);
          }}
          onCreated={(recipeId) => {
            if (!recipeCreationDraft) {
              setSelectedRecipeId(recipeId);
              return;
            }

            const consumedDraft = consumeRecipeCreationDraft();
            if (!consumedDraft) {
              setSelectedRecipeId(recipeId);
              return;
            }

            startMealPlacementFromRecipe({
              recipeId,
              requestedAtWeekStartDate: consumedDraft.requestedAtWeekStartDate,
              source: {
                kind: "meals-slot",
                dayIndex: consumedDraft.dayIndex,
                mealType: consumedDraft.mealType,
              },
            });
          }}
        />
        {selectedRecipeData ? (
          <RecipeEditSheet
            recipe={selectedRecipeData}
            isOpen={isEditSheetOpen}
            onOpenChange={setIsEditSheetOpen}
          />
        ) : null}
        {recipeBoard && isAddToListOpen ? (
          <AddIngredientsContainer
            isOpen={isAddToListOpen}
            board={recipeBoard}
            onOpenChange={setIsAddToListOpen}
          />
        ) : null}
      </div>
      {isMobile && selectedRecipeId === null && (
        <FloatingActionButton
          label={mealieWebUrl ? "Open Mealie" : "Add recipe"}
          onClick={() => {
            if (mealieWebUrl) {
              openMealie(mealieWebUrl, { needsPin: true });
            } else {
              setIsCreateSheetOpen(true);
            }
          }}
        />
      )}
    </section>
  );
}
