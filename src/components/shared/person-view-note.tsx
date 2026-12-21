import { X } from "lucide-react";
import { useFamilyMemberMap } from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useThemeStore } from "@/stores/theme-store";

/**
 * The one line every page that follows the header's person shows while someone
 * is picked: whose view it is, what the page narrows to (their own things and the
 * family's), and a way back to everyone. One shape everywhere, so the rule is
 * learned once; pages that stay family-wide (meals, lists, photos) don't show it.
 */
export function PersonViewNote({
  detail,
  className,
}: {
  /** What the page shows for the person, e.g. their chores and anyone's. */
  detail: string | ((name: string) => string);
  className?: string;
}) {
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const showPerson = useThemeStore((s) => s.showPerson);
  const member = useFamilyMemberMap().get(personId ?? "");
  if (!member) return null;

  const title = `${member.name}'s view`;
  return (
    <section
      aria-label={title}
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-3 rounded-xl bg-muted/60 py-1.5 pr-1.5 pl-2",
        className,
      )}
    >
      <MemberAvatar
        name={member.name}
        color={member.color}
        avatarUrl={member.avatarUrl}
        hat={member.hat}
        className="h-8 w-8 text-sm"
      />
      <p className="min-w-0 flex-1 text-sm leading-5">
        <span className="font-semibold text-foreground">{title}</span>
        <span className="block text-muted-foreground">
          {typeof detail === "function" ? detail(member.name) : detail}
        </span>
      </p>
      <Button
        type="button"
        variant="ghost"
        className="min-h-11 gap-1.5"
        onClick={() => showPerson(null)}
      >
        <X className="h-4 w-4" aria-hidden="true" />
        Show everyone
      </Button>
    </section>
  );
}
