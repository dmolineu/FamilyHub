import { useState } from "react";
import {
  useEndLearnSession,
  useFamilyMembers,
  useLearnSettings,
  useLearnToday,
  useStartLearnSession,
} from "@/api";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import { openLearnSite } from "@/lib/games-agent";
import type { FamilyMember, LearnSite } from "@/lib/types";

/** The longest a free kid's session or a parent's opens for at once. */
const MAX_OPEN_MINUTES = 60;
/** Extra-time lengths a parent can grant with their PIN once a kid's daily limit is used. */
const EXTRA_MINUTES = [15, 30, 60];
/** The lengths a kid may buy when Learn costs points, in blocks. */
const PAID_BLOCKS = [1, 2, 3, 4, 6];

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/**
 * Opening a Learn site on the wall (plan PLAN-2026-12-13-learn-sites.md, phase 2): who is
 * learning (the person showing, or a choice of those who see the site), then for a kid
 * on free Learn the rest of today's time (up to an hour), for a kid when Learn costs
 * points a length to pay for, and for a parent their own PIN. FamilyHub starts the
 * session and the screen helper opens the site in its own window. If the helper can't,
 * the session is ended at once, so the kid's minutes aren't used up.
 */
export function LearnStart({
  site,
  personId,
}: {
  site: LearnSite;
  personId: string | null;
}) {
  const members = useFamilyMembers();
  const settings = useLearnSettings().data;
  const todayQuery = useLearnToday();
  const start = useStartLearnSession();
  const end = useEndLearnSession();
  const canSee = (member: FamilyMember) =>
    site.memberIds.length === 0 || site.memberIds.includes(member.id);
  const showing = members.find(
    (member) => member.id === personId && canSee(member),
  );
  const [chosenId, setChosenId] = useState<string | null>(showing?.id ?? null);
  const [extraMinutes, setExtraMinutes] = useState<number | null>(null);
  const [openedTitle, setOpenedTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const learner = members.find((member) => member.id === chosenId);

  const open = async (
    minutes: number,
    auth?: { pin: string; approverMemberId?: string; parentOverride?: boolean },
  ) => {
    if (!learner) return;
    setError(null);
    setBusy(true);
    try {
      const session = (
        await start.mutateAsync({
          memberId: learner.id,
          siteId: site.id,
          minutes,
          ...(auth?.pin ? { pin: auth.pin } : {}),
          ...(auth?.approverMemberId
            ? { approverMemberId: auth.approverMemberId }
            : {}),
          ...(auth?.parentOverride ? { parentOverride: true } : {}),
        })
      ).data;
      try {
        const opened = await openLearnSite(session.id);
        setOpenedTitle(opened.title);
      } catch (e) {
        // Nothing opened, so give the minutes back.
        await end
          .mutateAsync({ id: session.id, memberId: learner.id })
          .catch(() => undefined);
        throw e;
      }
    } catch (e) {
      setError(messageOf(e, `${site.title} didn't open.`));
      if (auth?.pin) throw e;
    } finally {
      setBusy(false);
    }
  };

  if (openedTitle) {
    return (
      <p role="status" className="py-4 text-lg">
        {openedTitle} is open. To come back, tap Back to hub on the right, then
        tap it again.
      </p>
    );
  }

  const errorLine = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  if (!learner) {
    return (
      <fieldset className="m-0 space-y-3 border-0 p-0 py-4">
        <legend className="mb-3 text-lg font-medium">Who is learning?</legend>
        <div className="flex flex-wrap gap-2">
          {members.filter(canSee).map((member) => (
            <Button
              key={member.id}
              type="button"
              variant="outline"
              className="h-14 rounded-full px-6 text-lg"
              onClick={() => setChosenId(member.id)}
            >
              {member.name}
            </Button>
          ))}
        </div>
      </fieldset>
    );
  }

  if ((learner.role ?? "PARENT") === "PARENT") {
    return (
      <div className="space-y-3 py-4">
        <ParentPinPad
          prompt={`${learner.name}'s PIN to open ${site.title}`}
          submitLabel={`Open ${site.title}`}
          memberId={learner.id}
          askEveryTime
          onSubmit={(_, pin) => open(MAX_OPEN_MINUTES, { pin })}
        />
        {errorLine}
      </div>
    );
  }

  const today = todayQuery.data?.find((entry) => entry.memberId === learner.id);
  if (!settings || !today) {
    return <p className="py-4 text-sm text-muted-foreground">Loading…</p>;
  }
  const left =
    today.limitMinutes === null
      ? MAX_OPEN_MINUTES
      : today.limitMinutes - today.usedMinutes;
  if (left <= 0) {
    const extraChoices = settings.costsPoints
      ? PAID_BLOCKS.map((n) => n * settings.blockMinutes)
      : EXTRA_MINUTES;
    return (
      <div className="space-y-4 py-4">
        <p className="text-lg">
          {learner.name} has used today's Learn time. It starts again tomorrow.
        </p>
        {extraMinutes === null ? (
          <div className="space-y-2 border-t pt-3">
            <p className="text-sm font-medium text-muted-foreground">
              Parent PIN to add more time:
            </p>
            <div className="flex flex-wrap gap-2">
              {extraChoices.map((minutes) => (
                <Button
                  key={minutes}
                  type="button"
                  variant="outline"
                  className="h-12 px-4 text-base"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setExtraMinutes(minutes);
                  }}
                >
                  +{minutes} min
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3 border-t pt-3">
            <ParentPinPad
              prompt={`Parent PIN to give ${learner.name} ${extraMinutes} more minutes`}
              submitLabel={`Open ${site.title} (${extraMinutes} min)`}
              askEveryTime
              onSubmit={(approverMemberId, pin) =>
                open(extraMinutes, {
                  pin,
                  approverMemberId,
                  parentOverride: true,
                })
              }
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(null);
                setExtraMinutes(null);
              }}
            >
              Back
            </Button>
          </div>
        )}
        {errorLine}
      </div>
    );
  }

  if (settings.costsPoints) {
    const lengths = PAID_BLOCKS.map((n) => n * settings.blockMinutes).filter(
      (minutes) => minutes <= left,
    );
    return (
      <div className="space-y-3 py-4">
        <p className="text-lg">How long, {learner.name}?</p>
        {lengths.length === 0 ? (
          <p className="text-muted-foreground">
            Only {left} minutes are left today, less than one block of{" "}
            {settings.blockMinutes}.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {lengths.map((minutes) => {
              const cost =
                (minutes / settings.blockMinutes) * settings.pointsPerBlock;
              return (
                <Button
                  key={minutes}
                  type="button"
                  variant="outline"
                  className="h-14 px-5 text-base"
                  disabled={busy}
                  onClick={() => open(minutes)}
                >
                  {minutes} minutes · {cost} {cost === 1 ? "point" : "points"}
                </Button>
              );
            })}
          </div>
        )}
        {errorLine}
      </div>
    );
  }

  const minutes = Math.min(left, MAX_OPEN_MINUTES);
  return (
    <div className="space-y-3 py-4">
      <Button
        type="button"
        className="h-14 px-6 text-lg"
        disabled={busy}
        onClick={() => open(minutes)}
      >
        Open {site.title} for {minutes} minutes
      </Button>
      <p className="text-sm text-muted-foreground">
        To come back early, tap Back to hub on the right twice. Save your work
        first: the site closes. The minutes you don't use stay for later.
      </p>
      {errorLine}
    </div>
  );
}
