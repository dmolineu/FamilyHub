import { useFamilyMembers } from "@/api";
import { Button } from "@/components/ui/button";
import { formatDateTimeInZone } from "@/lib/chore-times";
import type { MovieAsk } from "@/lib/types";

interface MovieAskApprovalsProps {
  /** The waiting asks; nothing shows when there are none. */
  asks: MovieAsk[];
  timeZone?: string;
  busy: boolean;
  onDecide: (ask: MovieAsk, decision: "approve" | "decline") => void;
}

/**
 * Movies a kid asked for, in the unlocked Approvals sheet. Movie Night itself is
 * only on the wall, so this is where a parent's phone decides them (user,
 * 2026-12-14). Seerr keeps no reason, so declining asks for none.
 */
export function MovieAskApprovals({
  asks,
  timeZone,
  busy,
  onDecide,
}: MovieAskApprovalsProps) {
  const members = useFamilyMembers();
  if (asks.length === 0) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Movies
      </h3>
      <ul aria-label="Movies asked for" className="space-y-2">
        {asks.map((ask) => {
          const asker = members.find((m) => m.id === ask.askedByMemberId);
          return (
            <li
              key={ask.id}
              className="space-y-3 rounded-xl border border-border bg-card p-3"
            >
              <div className="min-w-0">
                <p className="font-semibold text-foreground">
                  {ask.year ? `${ask.title} (${ask.year})` : ask.title}
                </p>
                <p className="text-sm text-muted-foreground">
                  {asker?.name ?? "Someone"} · asked{" "}
                  {formatDateTimeInZone(ask.createdAt, timeZone)}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  className="min-h-11 flex-1"
                  aria-label={`Approve ${ask.title}`}
                  disabled={busy}
                  onClick={() => onDecide(ask, "approve")}
                >
                  Approve
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 flex-1"
                  aria-label={`Decline ${ask.title}`}
                  disabled={busy}
                  onClick={() => onDecide(ask, "decline")}
                >
                  Decline
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
