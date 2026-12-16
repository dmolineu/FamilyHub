import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveFormDialog } from "@/components/ui/responsive-form-dialog";
import { ThermostatPanel } from "./thermostat-panel";

/**
 * The thermostat over whatever is showing: from Home's card, or a tapped alert. Always the
 * same size, whatever it shows (user, 2026-12-16): tall enough for a parent's PIN pad with
 * its error, the tallest thing in it.
 */
export function ThermostatSheet({ onClose }: { onClose: () => void }) {
  return (
    <ResponsiveFormDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Thermostat"
      dialogClassName="h-[43rem] max-w-xl"
      titleClassName="text-xl"
      desktopHeaderRight={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close"
          onClick={onClose}
          className="h-11 w-11"
        >
          <X className="h-5 w-5" aria-hidden />
        </Button>
      }
    >
      <ThermostatPanel />
    </ResponsiveFormDialog>
  );
}
