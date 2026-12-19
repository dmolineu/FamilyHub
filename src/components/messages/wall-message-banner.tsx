import { MessageSquare } from "lucide-react";
import { useEffect } from "react";
import { useDismissWallMessage, useFamilyData, useWallMessages } from "@/api";
import { Button } from "@/components/ui/button";
import { formatTimeInZone } from "@/lib/chore-times";
import type { WallMessage } from "@/lib/types";
import { useDisplayStore } from "@/stores/display-store";

/** Message ids this screen has already read aloud, newest last. */
export const SPOKEN_MESSAGES_KEY = "family-hub-spoken-messages";
const SPOKEN_KEEP = 50;

function readSpoken(): string[] {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(SPOKEN_MESSAGES_KEY) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function rememberSpoken(ids: string[]): void {
  try {
    localStorage.setItem(
      SPOKEN_MESSAGES_KEY,
      JSON.stringify(ids.slice(-SPOKEN_KEEP)),
    );
  } catch {
    // Private mode or full storage: at worst a message is read twice.
  }
}

/** What the wall says for a message: who it is from, then the message. */
function spokenText(message: WallMessage): string {
  return message.fromName
    ? `Message from ${message.fromName}. ${message.text}`
    : `Message. ${message.text}`;
}

/**
 * Messages for the wall, shown large across the top of the wall screen (over the
 * photo frame too) and read aloud once each with the browser's own voice, so the
 * kitchen hears "Dinner in 10 minutes!" without anyone looking. Which messages
 * were read is kept per screen, so a reload or a refetch never repeats one.
 * Phones and laptops send and see messages in the Message the wall sheet instead.
 */
export function WallMessageBanner({ enabled }: { enabled: boolean }) {
  const isWall = useDisplayStore((s) => s.mode === "wall");
  const active = enabled && isWall;
  const messages = useWallMessages({ enabled: active }).data ?? [];
  const dismiss = useDismissWallMessage();
  const timeZone = useFamilyData()?.timezone;

  useEffect(() => {
    if (!active || messages.length === 0) return;
    const spoken = readSpoken();
    // Oldest first, so several new messages are read in the order they were sent.
    const fresh = [...messages].reverse().filter((m) => !spoken.includes(m.id));
    if (fresh.length === 0) return;
    const voice =
      typeof window !== "undefined" ? window.speechSynthesis : undefined;
    for (const message of fresh) {
      if (voice && typeof SpeechSynthesisUtterance !== "undefined") {
        voice.speak(new SpeechSynthesisUtterance(spokenText(message)));
      }
    }
    rememberSpoken([...spoken, ...fresh.map((m) => m.id)]);
  }, [active, messages]);

  if (!active || messages.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[210] flex flex-col items-center gap-3 px-4">
      {messages.slice(0, 3).map((message) => (
        <section
          key={message.id}
          aria-label="Message for the family"
          className="pointer-events-auto flex w-full max-w-3xl items-center gap-4 rounded-2xl border border-primary/40 bg-card p-4 shadow-2xl"
        >
          <MessageSquare
            className="h-8 w-8 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            {message.text && (
              <p className="break-words text-2xl font-semibold text-foreground">
                {message.text}
              </p>
            )}
            {message.drawingDataUrl && (
              <img
                src={message.drawingDataUrl}
                alt="Hand-drawn wall note"
                className="mt-2 max-h-64 rounded-lg border border-border bg-white object-contain"
              />
            )}
            <p className="text-sm text-muted-foreground">
              {message.fromName ? `From ${message.fromName} · ` : ""}
              {formatTimeInZone(message.createdAt, timeZone)}
            </p>
          </div>
          <Button
            type="button"
            className="min-h-11 shrink-0"
            disabled={dismiss.isPending}
            onClick={() => dismiss.mutate(message.id)}
          >
            Got it
          </Button>
        </section>
      ))}
    </div>
  );
}
