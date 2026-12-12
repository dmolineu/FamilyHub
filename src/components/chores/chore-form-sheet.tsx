import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import type { ChoreFormData, ChoreFormInput } from "@/lib/validations";
import { ChoreForm } from "./chore-form";

interface ChoreFormSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ChoreFormData) => void;
  isPending?: boolean;
  defaultValues?: Partial<ChoreFormInput>;
  title?: string;
  onRemove?: () => void;
}

export function ChoreFormSheet({
  isOpen,
  onClose,
  onSubmit,
  isPending = false,
  defaultValues,
  title = "New Chore",
  onRemove,
}: ChoreFormSheetProps) {
  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      initialHeight="half"
    >
      <ChoreForm
        defaultValues={defaultValues}
        onSubmit={onSubmit}
        onCancel={onClose}
        isPending={isPending}
      />
      {onRemove && (
        <div className="mt-4 border-t border-border pt-4">
          <Button
            type="button"
            variant="destructive"
            className="min-h-11 w-full gap-2"
            disabled={isPending}
            onClick={onRemove}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Remove chore
          </Button>
        </div>
      )}
    </MobileSheet>
  );
}

export type { ChoreFormSheetProps };
