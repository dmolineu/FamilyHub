import { useFamilyMembers } from "@/api";
import {
  useRemoveTrustedPhone,
  useTrustedPhones,
} from "@/api/hooks/use-trusted-phones";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import type { FamilyMember, TrustedPhoneSummary } from "@/lib/types";
import { useDeviceOwnerStore, useTrustedPhoneStore } from "@/stores";

/** What this phone asks of its owner, or null when it isn't a parent's. */
function aboutThisPhone(
  owner: FamilyMember | undefined,
  trusted: boolean,
): string | null {
  if (!owner || (owner.role ?? "PARENT") !== "PARENT") return null;
  if (trusted) {
    return "This phone doesn't ask for your PIN, except for restoring a backup, deleting the family, adding or removing people and devices, authenticator apps, and deleting a photo. Tap Lock in Settings or Approvals before you hand it to a kid.";
  }
  if (!owner.hasPin) {
    return "Set a PIN on your profile, enter it once here, and this phone won't keep asking for it.";
  }
  return "Enter your PIN once more on this phone and it won't keep asking for it.";
}

/**
 * Settings → Alerts, under "Who uses this device?": whether this phone is trusted, and
 * every trusted phone in the family, so a lost one can be cut off from any other screen.
 */
export function TrustedPhones() {
  const members = useFamilyMembers();
  const ownerId = useDeviceOwnerStore((s) => s.ownerMemberId);
  const own = useTrustedPhoneStore((s) => s.phone);
  const { data } = useTrustedPhones();
  const remove = useRemoveTrustedPhone();

  const phones = data?.data ?? [];
  const about = aboutThisPhone(
    members.find((member) => member.id === ownerId),
    own !== null && own.memberId === ownerId,
  );
  if (!about && phones.length === 0) return null;

  const nameOf = (phone: TrustedPhoneSummary) =>
    `${members.find((m) => m.id === phone.memberId)?.name ?? "A parent"}'s ${phone.label}`;

  return (
    <div className="space-y-2 pt-1">
      {about && <p className="text-xs text-muted-foreground">{about}</p>}
      {phones.length > 0 && (
        <>
          <h4 className="text-xs font-semibold text-foreground">
            Phones that don't ask for a PIN
          </h4>
          <ul className="divide-y divide-border">
            {phones.map((phone) => (
              <li
                key={phone.id}
                className="flex min-h-11 items-center justify-between gap-2 text-sm"
              >
                <span>{nameOf(phone)}</span>
                {phone.id === own?.id ? (
                  <span className="text-xs text-muted-foreground">
                    This phone
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    aria-label={`Remove ${nameOf(phone)}`}
                    disabled={remove.isPending}
                    onClick={() =>
                      remove.mutate(phone.id, {
                        onError: () =>
                          toast({
                            title: "Could not remove that phone",
                            variant: "destructive",
                          }),
                      })
                    }
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
