import { useEffect, useState } from "react";
import {
  Toast,
  type ToastActionElement,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";

const TOAST_LIMIT = 3;
const TOAST_REMOVE_DELAY = 5000;

type ToastData = {
  id: string;
  title?: string;
  description?: string;
  action?: ToastActionElement;
  variant?: "default" | "destructive";
  open: boolean;
  /** Radix runs its own close timer, so it needs the same length (Infinity = stays). */
  duration: number;
};

let toastCount = 0;
const listeners: Array<(toasts: ToastData[]) => void> = [];
let memoryToasts: ToastData[] = [];

function genId() {
  toastCount = (toastCount + 1) % Number.MAX_SAFE_INTEGER;
  return toastCount.toString();
}

function dispatch(toasts: ToastData[]) {
  memoryToasts = toasts;
  for (const listener of listeners) {
    listener(toasts);
  }
}

export function toast({
  title,
  description,
  action,
  variant,
  duration = TOAST_REMOVE_DELAY,
}: Omit<ToastData, "id" | "open" | "duration"> & { duration?: number }) {
  const id = genId();
  const newToast: ToastData = {
    id,
    title,
    description,
    action,
    variant,
    open: true,
    duration:
      Number.isFinite(duration) && duration > 0
        ? duration
        : Number.POSITIVE_INFINITY,
  };

  dispatch(
    [newToast, ...memoryToasts.filter((t) => t.open)].slice(0, TOAST_LIMIT),
  );

  // A duration of Infinity (or <= 0) keeps the toast until the user dismisses
  // it — used by the PWA update prompt so the Reload action can't time out.
  if (Number.isFinite(duration) && duration > 0) {
    setTimeout(() => dismiss(id), duration);
  }

  return id;
}

/** Closes one toast (its X, its action, or a swipe). */
function dismiss(id: string) {
  dispatch(memoryToasts.map((t) => (t.id === id ? { ...t, open: false } : t)));
}

function useToastState() {
  const [toasts, setToasts] = useState<ToastData[]>(memoryToasts);

  useEffect(() => {
    listeners.push(setToasts);
    return () => {
      const index = listeners.indexOf(setToasts);
      if (index > -1) listeners.splice(index, 1);
    };
  }, []);

  return toasts;
}

export function Toaster() {
  const toasts = useToastState();

  return (
    <ToastProvider>
      {toasts.map(
        ({ id, title, description, action, variant, open, duration }) => (
          <Toast
            key={id}
            open={open}
            duration={duration}
            // Radix asks to close on X, on an action tap and on a swipe; `open` is
            // controlled here, so without this none of those closed anything.
            onOpenChange={(next) => {
              if (!next) dismiss(id);
            }}
            variant={variant}
            interactive={Boolean(action)}
          >
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        ),
      )}
      <ToastViewport />
    </ToastProvider>
  );
}
