import { ClipboardList, ShieldCheck, Star } from "lucide-react";
import { useState } from "react";
import { useFamilyMemberMap, usePendingApprovalCount } from "@/api";
import { ChoreApprovalsSheet } from "@/components/chores/chore-approvals-sheet";
import { ChoreLogSheet } from "@/components/chores/chore-log-sheet";
import { RewardsContent } from "@/components/chores/rewards-sheet";
import { MOBILE_FAB_SCROLL_PADDING, PersonViewNote } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks";
import { useThemeStore } from "@/stores";

export function RewardsView() {
  const isMobile = useIsMobile();
  const memberMap = useFamilyMemberMap();
  const activeMemberId = useThemeStore(
    (state) => state.person?.memberId ?? null,
  );
  const activeMember = activeMemberId
    ? memberMap.get(activeMemberId)
    : undefined;
  const pendingCount = usePendingApprovalCount().data ?? 0;

  const [isApprovalsOpen, setApprovalsOpen] = useState(false);
  const [isLogOpen, setLogOpen] = useState(false);

  return (
    <>
      <div
        className="flex-1 overflow-y-auto p-4 sm:p-6"
        style={{
          paddingBottom: isMobile ? MOBILE_FAB_SCROLL_PADDING : undefined,
        }}
      >
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Star
                className="h-6 w-6 text-amber-500 fill-amber-400"
                aria-hidden="true"
              />
              <h1 className="text-[24px] leading-8 font-semibold text-foreground">
                Rewards
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {pendingCount > 0 && (
                <Button
                  type="button"
                  className="min-h-11"
                  onClick={() => setApprovalsOpen(true)}
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {pendingCount} to approve
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setLogOpen(true)}
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                Chore log
              </Button>
            </div>
          </div>

          <PersonViewNote
            detail={(name) =>
              `${name}'s points and the rewards ${name} can get`
            }
          />

          <RewardsContent
            isOpen
            lockedMemberId={activeMember ? activeMember.id : null}
          />
        </div>
      </div>

      <ChoreApprovalsSheet
        isOpen={isApprovalsOpen}
        onClose={() => setApprovalsOpen(false)}
      />
      <ChoreLogSheet isOpen={isLogOpen} onClose={() => setLogOpen(false)} />
    </>
  );
}
