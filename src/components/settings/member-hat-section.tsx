import { useState } from "react";
import { useFamilyMemberById, useSetMemberHat } from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { MEMBER_HATS } from "@/components/shared/member-hat-art";
import { cn } from "@/lib/utils";

interface MemberHatSectionProps {
  memberId: string;
}

/**
 * A hat over a member's picture, everywhere it shows: a Santa hat in December, a
 * party hat on a birthday. Saved at once for every screen; tapping the chosen
 * hat again leaves it on, and "No hat" takes it off.
 */
export function MemberHatSection({ memberId }: MemberHatSectionProps) {
  const member = useFamilyMemberById(memberId);
  const setHat = useSetMemberHat();
  // Shown checked while saving, so the tap answers at once.
  const [pending, setPending] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  if (!member) return null;

  const hat = pending !== undefined ? pending : (member.hat ?? null);
  const groupName = `member-hat-${memberId}`;

  const choose = (value: string | null) => {
    setError(null);
    setPending(value);
    setHat.mutate(
      { id: memberId, hat: value },
      {
        onSettled: () => setPending(undefined),
        onError: (failure) => setError(failure.message),
      },
    );
  };

  const options = [
    { id: null, label: "No hat" },
    ...MEMBER_HATS.map((h) => ({ id: h.id, label: h.label })),
  ];

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Hat
      </h3>
      <div
        role="radiogroup"
        aria-label={`${member.name}'s hat`}
        className="grid grid-cols-3 gap-2 sm:grid-cols-5"
      >
        {options.map((option) => {
          const selected = hat === option.id;
          return (
            <label
              key={option.id ?? "none"}
              className={cn(
                "flex min-h-24 cursor-pointer flex-col items-center justify-end gap-2 rounded-xl border p-2 pt-6 text-xs font-medium",
                selected
                  ? "border-primary bg-primary/10 ring-2 ring-primary"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              <input
                type="radio"
                name={groupName}
                className="sr-only"
                checked={selected}
                aria-label={option.label}
                onChange={() => choose(option.id)}
              />
              <MemberAvatar
                name={member.name}
                color={member.color}
                avatarUrl={member.avatarUrl}
                hat={option.id}
                className="h-10 w-10 text-sm"
              />
              <span aria-hidden="true">{option.label}</span>
            </label>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
