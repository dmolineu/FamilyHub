import { Bell } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useFamilyMembers } from "@/api";
import { useAlerts } from "@/api/hooks/use-alerts";
import { cn } from "@/lib/utils";
import { useDeviceOwnerStore, useThemeStore } from "@/stores";
import { useDisplayStore } from "@/stores/display-store";

const AlertsDrawer = lazy(() =>
  import("./alerts-drawer").then((m) => ({ default: m.AlertsDrawer })),
);

/**
 * Header alert bell with live badge count. Uses the currently tapped profile
 * (`useThemeStore`) if active, otherwise the device owner on personal phones,
 * or "Everyone" on shared wall displays.
 */
export function AlertsBell({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const wall = useDisplayStore((s) => s.mode === "wall");
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const ownerMemberId = useDeviceOwnerStore((s) => s.ownerMemberId);
  const members = useFamilyMembers();

  const effectiveMemberId = personId ?? (wall ? null : ownerMemberId);
  const { data } = useAlerts(effectiveMemberId);

  const count = data?.totalCount ?? 0;
  const hasAction = (data?.parentAttentionCount ?? 0) > 0;
  const ownerName = effectiveMemberId
    ? (members.find((m) => m.id === effectiveMemberId)?.name ?? null)
    : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={count > 0 ? `Alerts (${count} active)` : "Alerts"}
        data-testid="alerts-bell-button"
        className={cn(
          "relative flex h-11 w-11 items-center justify-center rounded-lg text-foreground/75 transition-colors hover:bg-muted hover:text-foreground",
          className,
        )}
      >
        <Bell className="h-5 w-5" />
        {count > 0 && (
          <span
            data-testid="alerts-bell-badge"
            className={cn(
              "absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white",
              hasAction ? "bg-red-600" : "bg-primary",
            )}
          >
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {open && (
        <Suspense fallback={null}>
          <AlertsDrawer
            isOpen={open}
            onClose={() => setOpen(false)}
            alerts={data?.alerts ?? []}
            ownerName={ownerName}
          />
        </Suspense>
      )}
    </>
  );
}
