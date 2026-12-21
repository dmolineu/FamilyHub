import {
  useChoresBoard,
  useFamilyMemberMap,
  useLists,
  useMealsBoard,
} from "@/api";
import { formatLocalDate, getWeekStartSunday } from "@/lib/time-utils";
import { useThemeStore } from "@/stores";
import {
  deriveChoresSummary,
  deriveListsSummary,
  deriveMealsSummary,
} from "../lib/large-home-selectors";

export function useLargeHomeSummaries({
  now = new Date(),
}: {
  now?: Date;
} = {}) {
  const weekStart = formatLocalDate(getWeekStartSunday(now));
  const chores = useChoresBoard();
  const meals = useMealsBoard(weekStart);
  const lists = useLists();
  // The person shown in the header narrows the chores line to them.
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const person = useFamilyMemberMap().get(personId ?? "") ?? null;

  return {
    chores: deriveChoresSummary({
      board: chores.data?.data ?? null,
      isLoading: chores.isLoading,
      isError: chores.isError,
      person,
    }),
    meals: deriveMealsSummary({
      board: meals.data?.data ?? null,
      today: now,
      isLoading: meals.isLoading,
      isError: meals.isError,
    }),
    lists: deriveListsSummary({
      lists: lists.data?.data ?? null,
      isLoading: lists.isLoading,
      isError: lists.isError,
    }),
  };
}
