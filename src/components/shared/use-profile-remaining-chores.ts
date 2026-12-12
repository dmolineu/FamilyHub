import { useChoresBoard } from "@/api/hooks/use-chores";
import { useThemeStore } from "@/stores";

/** Remaining Today chores for the loaded individual profile, or 0 in family view. */
export function useProfileRemainingChores(): number {
  const memberId = useThemeStore((state) => state.person?.memberId ?? null);
  const { data } = useChoresBoard({ enabled: memberId !== null });
  if (!memberId) return 0;
  return (
    data?.data.today.assignees.find((g) => g.member?.id === memberId)?.summary
      .remaining ?? 0
  );
}
