import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { shutDownScreen } from "@/lib/games-agent";

interface PowerOffDialogProps {
  onClose: () => void;
}

/**
 * "Turn off the wall screen?" for the rail's Power button. The Pi 5 has no sleep,
 * so off means a full shutdown; the button on the Pi starts it again, which the
 * question says so nobody is left wondering how to bring the screen back.
 */
export function PowerOffDialog({ onClose }: PowerOffDialogProps) {
  const [state, setState] = useState<"asking" | "turning-off" | "failed">(
    "asking",
  );
  const [error, setError] = useState("");

  const turnOff = async () => {
    setState("turning-off");
    try {
      await shutDownScreen();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The screen didn't turn off.");
      setState("failed");
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && state !== "turning-off") onClose();
      }}
    >
      <DialogContent>
        {/* The header is a row (title and close button), so the explanation sits
            below it rather than inside, where it became a second column. */}
        <DialogHeader className="mb-2">
          <DialogTitle>Turn off the wall screen?</DialogTitle>
        </DialogHeader>
        <DialogDescription className="mb-4 text-base leading-6">
          The screen goes dark and the Pi behind it shuts down. To turn it back
          on, press the button on the Pi.
        </DialogDescription>
        {state === "turning-off" && (
          <p className="text-sm text-muted-foreground" role="status">
            Turning off…
          </p>
        )}
        {state === "failed" && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={state === "turning-off"}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={turnOff}
            disabled={state === "turning-off"}
          >
            Turn off
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
