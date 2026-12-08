import { BookOpen, ChefHat, Link2Off, ShoppingCart } from "lucide-react";
import { useState } from "react";
import { useMealieConfig, useMealieSearch } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDebounce } from "@/hooks/use-debounce";
import type { MealSlot } from "@/lib/types";
import { useMealieStore } from "@/stores";
import { AddIngredientsContainer } from "./add-ingredients-container";
import { boardForSlot } from "./meal-ingredient-extraction";

interface MealMealieLinkProps {
  /** The planned slot; its primary meal carries the link. */
  slot: MealSlot;
  /** Kids and read-only screens can open a linked recipe but not change the link. */
  readOnly: boolean;
  disabled?: boolean;
  /** Saves the link (a Mealie slug) or removes it (null). */
  onLink: (slug: string | null) => void;
}

/**
 * A planned meal's Mealie recipe: open it over FamilyHub (anyone, no PIN, as decided
 * 2026-11-30), add its ingredients to the grocery list, or link and unlink it.
 * Renders nothing while the server has no Mealie.
 */
export function MealMealieLink({
  slot,
  readOnly,
  disabled = false,
  onLink,
}: MealMealieLinkProps) {
  const config = useMealieConfig();
  const openMealie = useMealieStore((state) => state.open);
  const [isPicking, setIsPicking] = useState(false);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 250);
  const [isAddingIngredients, setIsAddingIngredients] = useState(false);
  const enabled = config.data?.data.enabled === true;
  const search = useMealieSearch(debouncedQuery, enabled && isPicking);

  const prefix = config.data?.data.recipeUrlPrefix;
  const slug = slot.primary?.mealieSlug ?? null;
  if (!enabled || !prefix || !slot.primary) return null;

  if (slug) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => openMealie(prefix + slug, { needsPin: false })}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          Open the recipe
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => setIsAddingIngredients(true)}
        >
          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
          Add ingredients
        </Button>
        {!readOnly ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={disabled}
            onClick={() => onLink(null)}
          >
            <Link2Off className="h-4 w-4" aria-hidden="true" />
            Unlink
          </Button>
        ) : null}
        <AddIngredientsContainer
          isOpen={isAddingIngredients}
          board={boardForSlot(slot)}
          onOpenChange={setIsAddingIngredients}
        />
      </div>
    );
  }

  if (readOnly) return null;

  if (!isPicking) {
    return (
      <Button
        type="button"
        variant="outline"
        className="mt-3 min-h-11"
        disabled={disabled}
        onClick={() => setIsPicking(true)}
      >
        <ChefHat className="h-4 w-4" aria-hidden="true" />
        Link a Mealie recipe
      </Button>
    );
  }

  const results = search.data?.data ?? [];
  return (
    <div className="mt-3 space-y-2">
      <Label htmlFor="mealie-search">Search Mealie recipes</Label>
      <Input
        id="mealie-search"
        value={query}
        autoFocus
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Recipe name"
      />
      {search.isError ? (
        <p className="text-sm text-destructive">
          Mealie did not answer. Try again in a minute.
        </p>
      ) : search.isSuccess && results.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No Mealie recipe matches.
        </p>
      ) : (
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {results.map((recipe) => (
            <li key={recipe.slug}>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 w-full justify-start"
                disabled={disabled}
                onClick={() => {
                  setIsPicking(false);
                  setQuery("");
                  onLink(recipe.slug);
                }}
              >
                {recipe.name}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="ghost"
        className="min-h-11"
        onClick={() => setIsPicking(false)}
      >
        Cancel
      </Button>
    </div>
  );
}
