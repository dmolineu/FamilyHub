import { useState } from "react";
import {
  useDismissWallMessage,
  useFamilyData,
  useFamilyMembers,
  useSendWallMessage,
  useWallMessages,
} from "@/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { formatTimeInZone } from "@/lib/chore-times";
import { cn } from "@/lib/utils";

const MAX_LENGTH = 280;

interface WallMessageSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Sends a short message to the wall from any device ("Shoes on, we leave at 8"),
 * which the wall shows and reads aloud. Lists what is up on the wall now, each with
 * a way to take it down. No PIN: messages are notes, like a fridge whiteboard.
 */
export function WallMessageSheet({ isOpen, onClose }: WallMessageSheetProps) {
  const members = useFamilyMembers();
  const messages = useWallMessages({ enabled: isOpen }).data ?? [];
  const send = useSendWallMessage();
  const dismiss = useDismissWallMessage();
  const timeZone = useFamilyData()?.timezone;
  const [text, setText] = useState("");
  const [fromId, setFromId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setStatus(null);
    setError(null);
    try {
      await send.mutateAsync({ text: trimmed, fromMemberId: fromId });
      setText("");
      setStatus("Sent. The wall will show it and read it out.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through.");
    }
  };

  return (
    <MobileSheet isOpen={isOpen} onClose={onClose} title="Message the wall">
      <div className="space-y-5 py-2">
        <div className="space-y-1">
          <Label htmlFor="wall-message-text">Message</Label>
          <textarea
            id="wall-message-text"
            value={text}
            maxLength={MAX_LENGTH}
            rows={3}
            placeholder="Dinner in 10 minutes!"
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-md border border-input bg-input p-3 text-base"
          />
          <p className="text-right text-xs text-muted-foreground">
            {text.length} / {MAX_LENGTH}
          </p>
        </div>

        {/* biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons */}
        <div role="group" aria-label="From" className="space-y-2">
          <p className="text-sm font-medium text-foreground">From (optional)</p>
          <div className="flex flex-wrap gap-2">
            {members.map((member) => {
              const pressed = fromId === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setFromId(pressed ? null : member.id)}
                  className={cn(
                    "min-h-11 rounded-full px-4 text-sm font-medium",
                    pressed
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-foreground",
                  )}
                >
                  {member.name}
                </button>
              );
            })}
          </div>
        </div>

        <Button
          type="button"
          className="h-11 w-full"
          disabled={!text.trim() || send.isPending}
          onClick={submit}
        >
          Send to the wall
        </Button>
        {status && (
          <p role="status" className="rounded-lg bg-muted px-3 py-2 text-sm">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {messages.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              On the wall now
            </h3>
            <ul aria-label="On the wall now" className="space-y-2">
              {messages.map((message) => (
                <li
                  key={message.id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-medium text-foreground">
                      {message.text}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {message.fromName ? `From ${message.fromName} · ` : ""}
                      {formatTimeInZone(message.createdAt, timeZone)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 shrink-0"
                    aria-label={`Take down ${message.text}`}
                    disabled={dismiss.isPending}
                    onClick={() => dismiss.mutate(message.id)}
                  >
                    Take down
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </MobileSheet>
  );
}
