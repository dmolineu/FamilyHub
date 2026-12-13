import { useState } from "react";
import { useCreatePoll } from "@/api/hooks/use-phase4";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { toast } from "@/components/ui/toaster";

export function CreatePollSheet({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const createPoll = useCreatePoll();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", "", ""]);

  const handleCreate = async () => {
    const cleanQ = question.trim();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2) {
      toast({
        title: "Enter a question and at least 2 options",
        variant: "destructive",
      });
      return;
    }
    try {
      await createPoll.mutateAsync({ question: cleanQ, options: cleanOpts });
      setQuestion("");
      setOptions(["", "", ""]);
      toast({ title: "Poll posted to Home!" });
      onClose();
    } catch {
      toast({ title: "Could not create poll", variant: "destructive" });
    }
  };

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Start a Family Poll"
      initialHeight="half"
    >
      <div className="space-y-4 pb-4">
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Question (e.g. Friday night dinner?)"
        />
        <div className="space-y-2">
          {options.map((opt, idx) => (
            <Input
              key={`poll-opt-${idx}`}
              value={opt}
              onChange={(e) =>
                setOptions((prev) =>
                  prev.map((v, i) => (i === idx ? e.target.value : v)),
                )
              }
              placeholder={`Option ${idx + 1}${idx >= 2 ? " (optional)" : ""}`}
            />
          ))}
        </div>
        <Button
          type="button"
          className="w-full"
          disabled={createPoll.isPending}
          onClick={() => void handleCreate()}
        >
          Post Poll to Home
        </Button>
      </div>
    </MobileSheet>
  );
}
