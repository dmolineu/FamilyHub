import { useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePinPromptStore, useTrustedPhoneStore } from "@/stores";
import { ParentPinPad } from "./parent-pin-pad";

/**
 * Shows the one PIN prompt the HTTP client opens when the server wants a typed PIN
 * (`usePinPromptStore`). Mounted once, over whatever screen started the step.
 */
export function PinPromptHost() {
  const asking = usePinPromptStore((state) => state.asking);
  const answer = usePinPromptStore((state) => state.answer);
  const phone = useTrustedPhoneStore((state) => state.phone);

  useEffect(() => {
    usePinPromptStore.setState({ hosted: true });
    return () => {
      usePinPromptStore.setState({ hosted: false });
      usePinPromptStore.getState().answer(false);
    };
  }, []);

  return (
    <Dialog
      open={asking}
      onOpenChange={(open) => {
        if (!open) answer(false);
      }}
    >
      <DialogContent
        className="max-w-sm"
        // Not the PIN field, which would open a phone's keyboard over the keypad.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
      >
        <DialogHeader className="mb-1">
          <DialogTitle>Your PIN, please</DialogTitle>
        </DialogHeader>
        <DialogDescription className="mb-4">
          This step always asks for a parent's PIN.
        </DialogDescription>
        <ParentPinPad
          prompt="Which parent is this?"
          submitLabel="Continue"
          memberId={phone?.memberId}
          askEveryTime
          typedPinOnly
          onSubmit={async () => answer(true)}
        />
      </DialogContent>
    </Dialog>
  );
}
