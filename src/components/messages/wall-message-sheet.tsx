import { Pencil, Trash2 } from "lucide-react";
import { type PointerEvent, useRef, useState } from "react";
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
const INK_COLORS = ["#1e293b", "#dc2626", "#2563eb", "#16a34a"] as const;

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
  const [drawOpen, setDrawOpen] = useState(false);
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0]);
  const [hasDrawing, setHasDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const canvasPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onCanvasDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = canvasPoint(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setHasDrawing(true);
  };

  const onCanvasMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = canvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const onCanvasUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawing(false);
  };

  const submit = async () => {
    const trimmed = text.trim();
    const drawingDataUrl =
      hasDrawing && canvasRef.current
        ? canvasRef.current.toDataURL("image/png")
        : null;
    if (!trimmed && !drawingDataUrl) return;
    setStatus(null);
    setError(null);
    try {
      await send.mutateAsync({
        text: trimmed,
        fromMemberId: fromId,
        ...(drawingDataUrl ? { drawingDataUrl } : {}),
      });
      setText("");
      clearCanvas();
      setStatus("Sent. The wall will show it and read it out.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't go through.");
    }
  };

  return (
    <MobileSheet isOpen={isOpen} onClose={onClose} title="Post a Message">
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
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => setDrawOpen((v) => !v)}
            >
              <Pencil className="h-3.5 w-3.5" />
              {drawOpen ? "Hide sketch pad" : "Add finger drawing"}
            </Button>
            <p className="text-right text-xs text-muted-foreground">
              {text.length} / {MAX_LENGTH}
            </p>
          </div>
          {drawOpen && (
            <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {INK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Ink ${c}`}
                      onClick={() => setInkColor(c)}
                      className={cn(
                        "h-6 w-6 rounded-full border-2",
                        inkColor === c
                          ? "border-primary scale-110"
                          : "border-transparent",
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-xs"
                  onClick={clearCanvas}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </Button>
              </div>
              <canvas
                ref={canvasRef}
                width={800}
                height={500}
                onPointerDown={onCanvasDown}
                onPointerMove={onCanvasMove}
                onPointerUp={onCanvasUp}
                onPointerCancel={onCanvasUp}
                className="h-72 sm:h-80 w-full touch-none rounded-lg border border-border bg-white"
              />
            </div>
          )}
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
          disabled={(!text.trim() && !hasDrawing) || send.isPending}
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
