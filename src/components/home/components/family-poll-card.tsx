import { BarChart3, X } from "lucide-react";
import { useState } from "react";
import { useFamilyMembers } from "@/api";
import { useClosePoll, usePolls, useVotePoll } from "@/api/hooks/use-phase4";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { Button } from "@/components/ui/button";
import type { FamilyColor } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDeviceOwnerStore, useThemeStore } from "@/stores";

/** 1-tap wall avatar polls ("Pizza or Tacos?", "Movie Night pick"). */
export function FamilyPollCard({ className }: { className?: string }) {
  const members = useFamilyMembers();
  const { data: polls = [] } = usePolls();
  const votePoll = useVotePoll();
  const closePoll = useClosePoll();
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const ownerId = useDeviceOwnerStore((s) => s.ownerMemberId);
  const [selectedVoterId, setSelectedVoterId] = useState<string | null>(null);

  if (polls.length === 0) return null;

  const activeVoterId =
    selectedVoterId ?? personId ?? ownerId ?? members[0]?.id ?? null;

  return (
    <div className={cn("space-y-3", className)}>
      {polls.map((poll) => (
        <section
          key={poll.id}
          data-testid={`family-poll-${poll.id}`}
          className="rounded-2xl border border-border bg-card/90 p-3.5 shadow-xs"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                {poll.question}
              </h2>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-muted-foreground"
              aria-label="Close poll"
              onClick={() => closePoll.mutate(poll.id)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Voter picker strip */}
          {members.length > 1 && (
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">
                Voting as:
              </span>
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedVoterId(m.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                    activeVoterId === m.id
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m.name}
                </button>
              ))}
            </div>
          )}

          {/* Options with avatar tallies */}
          <div className="space-y-1.5">
            {poll.options.map((option, idx) => {
              const optionVotes = poll.votes.filter(
                (v) => v.optionIndex === idx,
              );
              const myVote = optionVotes.some(
                (v) => v.memberId === activeVoterId,
              );
              return (
                <button
                  key={`${poll.id}-${option}`}
                  type="button"
                  disabled={!activeVoterId}
                  onClick={() => {
                    if (!activeVoterId) return;
                    votePoll.mutate({
                      pollId: poll.id,
                      memberId: activeVoterId,
                      optionIndex: idx,
                    });
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors",
                    myVote
                      ? "border-primary bg-primary/10 font-semibold text-foreground"
                      : "border-border/70 bg-background/60 hover:bg-muted/60",
                  )}
                >
                  <span className="truncate">{option}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {optionVotes.map((v) => (
                      <MemberAvatar
                        key={v.memberId}
                        name={v.memberName}
                        color={v.color as FamilyColor}
                        className="h-5 w-5 text-[9px]"
                      />
                    ))}
                    <span className="ml-1 text-xs font-semibold text-muted-foreground">
                      {optionVotes.length}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
