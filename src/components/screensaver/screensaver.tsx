import { Cake, Lock } from "lucide-react";
import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useFamilyData,
  useFamilyMembers,
  useFolderPhotoSample,
  usePhotos,
  usePhotoUrl,
  useWeather,
} from "@/api";
import { useBirthdayContacts } from "@/api/hooks/use-birthday-contacts";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { useScreenHelper } from "@/components/shared/use-screen-helper";
import { Button } from "@/components/ui/button";
import {
  countdownLabel,
  todayInZone,
  upcomingBirthdays,
} from "@/lib/birthdays";
import { formatDayInZone, formatTimeInZone } from "@/lib/chore-times";
import { sleepScreen, wakeScreen } from "@/lib/games-agent";
import { isNightTime } from "@/lib/night";
import { cn } from "@/lib/utils";
import { weatherIcon } from "@/lib/weather-icons";
import { useScreensaverStore } from "@/stores";

interface ScreensaverProps {
  onDismiss: () => void;
  /** Shuffle the photos (the default); tests turn it off for a fixed order. */
  shuffle?: boolean;
  /** Epoch ms while the screen is locked in screensaver; null when unlocked. */
  lockedUntil?: number | null;
  /** Called once a parent enters their PIN to end a screen lock early. */
  onUnlock?: () => void;
}

/** Auto-advance interval (user request: every 10 seconds). */
export const SCREENSAVER_ADVANCE_MS = 10_000;
/** Horizontal travel that counts as a swipe rather than a tap. */
const SWIPE_PX = 50;
/** Any more movement than this is not a tap either (e.g. a vertical drag). */
const TAP_SLOP_PX = 12;
const CLOCK_TICK_MS = 15_000;

/**
 * The birthdays show for the first minute of every five on the clock (12:00, 12:05,
 * ...), not all the time (user, 2026-12-10). The clock ticks every 15 seconds, so
 * they come and go within 15 seconds of the minute.
 */
export const BIRTHDAYS_EVERY_MS = 5 * 60_000;
export const BIRTHDAYS_FOR_MS = 60_000;

/** At most this many birthdays are listed on the screensaver. */
const SCREENSAVER_BIRTHDAYS = 8;
/**
 * Every 10 minutes the time, weather and birthdays move to another corner, so
 * no part of a wall panel shows the same bright digits for hours (burn-in;
 * user request). Each move swaps top and bottom, and every other move left and
 * right as well, so all four corners take their turn.
 */
export const SCREENSAVER_SHIFT_MS = 10 * 60_000;
const CORNERS = [
  { name: "bottom-left", top: false, right: false },
  { name: "top-right", top: true, right: true },
  { name: "bottom-right", top: false, right: true },
  { name: "top-left", top: true, right: false },
] as const;

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * The photo frame: the family's photos every 10 seconds, with the time, the day
 * and date, the weather and everyone's birthday countdown. Swipe left or right
 * (or use the arrow keys) to move between photos; a tap or any other key closes
 * it. It covers the screen without closing anything beneath, and it swallows
 * its own taps and keys so a dialog underneath never sees them.
 */
export function Screensaver({
  onDismiss,
  shuffle = true,
  lockedUntil = null,
  onUnlock,
}: ScreensaverProps) {
  const photos = usePhotos();
  const family = useFamilyData();
  const members = useFamilyMembers();
  const weather = useWeather();
  const timeZone =
    family?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;

  const [now, setNow] = useState(() => new Date());
  const [showUnlock, setShowUnlock] = useState(false);
  const isLocked = lockedUntil !== null && lockedUntil > now.getTime();
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!isLocked) setShowUnlock(false);
  }, [isLocked]);

  // Pictures from the family's own photo folder join the uploads.
  const folderPhotos = useFolderPhotoSample();

  // One order per showing; reshuffled only when photos are added or removed.
  const idsKey = [
    ...(photos.data ?? []).map((photo) => photo.id),
    ...(folderPhotos.data ?? []),
  ].join("|");
  const order = useMemo(() => {
    const ids = idsKey ? idsKey.split("|") : [];
    return shuffle ? shuffled(ids) : ids;
  }, [idsKey, shuffle]);
  const count = order.length;
  const [index, setIndex] = useState(0);
  const currentId = count > 0 ? order[index % count] : null;
  const nextId = count > 1 ? order[(index + 1) % count] : null;
  const currentUrl = usePhotoUrl(currentId, "content");
  // Fetch the next photo ahead of time so the change is instant.
  usePhotoUrl(nextId, "content");

  // Keep showing the previous photo until the next one has loaded.
  const [shown, setShown] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!currentId) setShown(null);
    else if (currentUrl) setShown({ id: currentId, url: currentUrl });
  }, [currentId, currentUrl]);

  const step = useCallback(
    (by: 1 | -1) => {
      if (count === 0) return;
      setIndex((i) => (i + by + count) % count);
    },
    [count],
  );

  // Re-armed on every change, so a swipe restarts the 10 seconds.
  // biome-ignore lint/correctness/useExhaustiveDependencies: index is the re-arm trigger; dropping it would let a swipe land 1 second before the next auto-advance.
  useEffect(() => {
    if (count < 2) return;
    const timer = window.setTimeout(() => step(1), SCREENSAVER_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [index, count, step]);

  // Capture phase on window, ahead of any dialog's own Escape handling.
  // When the unlock PIN pad is open, let digits/Backspace/Enter reach it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (showUnlock) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setShowUnlock(false);
        }
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
      else if (lockedUntil !== null && lockedUntil > Date.now()) {
        setShowUnlock(true);
      } else onDismiss();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onDismiss, step, showUnlock, lockedUntil]);

  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const ignoreClick = useRef(false);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Keep the press from reaching a dialog's "tap outside to close".
    event.stopPropagation();
    pressStart.current = { x: event.clientX, y: event.clientY };
    ignoreClick.current = false;
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    const start = pressStart.current;
    pressStart.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      ignoreClick.current = true;
      // Swipe left (finger moves left) for the next photo, like a phone gallery.
      step(dx < 0 ? 1 : -1);
    } else if (Math.abs(dx) > TAP_SLOP_PX || Math.abs(dy) > TAP_SLOP_PX) {
      ignoreClick.current = true;
    }
  };

  // Close on click, not pointer up: the click is then spent on this layer and
  // cannot fall through to whatever is under the finger once it disappears.
  const onClick = () => {
    if (showUnlock) return;
    if (ignoreClick.current) {
      ignoreClick.current = false;
      return;
    }
    if (lockedUntil !== null && lockedUntil > Date.now()) {
      setShowUnlock(true);
      return;
    }
    onDismiss();
  };

  const birthdayContacts = useBirthdayContacts();
  const night = useScreensaverStore((s) => s.night);
  // During this device's night hours the wall shows nothing at all; a tap still wakes it.
  const dark =
    night.enabled && isNightTime(now, timeZone, night.from, night.to);
  const canSleepScreen = useScreenHelper();
  const sleptByNight = useRef(false);

  // On the wall, put the panel to sleep instead of lighting up a black screen
  // during Dark at night, and wake it again when night hours end.
  useEffect(() => {
    if (!canSleepScreen) return;
    if (dark) {
      if (sleptByNight.current) return;
      sleptByNight.current = true;
      sleepScreen().catch((error: unknown) =>
        console.warn("[wall] night sleep failed", error),
      );
    } else if (sleptByNight.current) {
      sleptByNight.current = false;
      wakeScreen().catch((error: unknown) =>
        console.warn("[wall] morning wake failed", error),
      );
    }
  }, [canSleepScreen, dark]);

  const nowIso = now.toISOString();
  const birthdaysMinute = now.getTime() % BIRTHDAYS_EVERY_MS < BIRTHDAYS_FOR_MS;
  // From the clock, not a timer: a screensaver opened and closed all day still
  // takes every corner in turn instead of starting in the same one each time.
  const corner =
    CORNERS[Math.floor(now.getTime() / SCREENSAVER_SHIFT_MS) % CORNERS.length];
  // Relatives' and friends' birthdays too; only the soonest few, so a long list of
  // friends can't grow over the photo.
  const birthdays = upcomingBirthdays(
    [...members, ...birthdayContacts],
    todayInZone(now, timeZone),
    366,
  ).slice(0, SCREENSAVER_BIRTHDAYS);
  const current = weather.data?.data?.current;
  const WeatherIcon = current
    ? weatherIcon(current.weatherCode, current.isDay)
    : null;

  return (
    <div
      data-testid="screensaver"
      // Not a dialog anyone is typing into: a wall may install an update under it.
      data-screensaver=""
      data-night={dark ? "true" : "false"}
      role="dialog"
      aria-modal="true"
      aria-label="Screensaver. Tap to close, swipe to change photo."
      className={cn(
        "fixed inset-0 z-[200] touch-none select-none overflow-hidden bg-black text-white",
        !showUnlock && "cursor-none",
      )}
      // A modal dialog underneath sets pointer-events: none on the body.
      style={{ pointerEvents: "auto" }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      // A cancelled press (the browser took over the gesture) is neither a
      // swipe nor a tap.
      onPointerCancel={() => {
        pressStart.current = null;
        ignoreClick.current = true;
      }}
      // Dragging across a photo would otherwise start the browser's own image
      // drag, which swallows the swipe.
      onDragStart={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {dark ? null : shown ? (
        <>
          {/* The same photo, blurred, fills the edges around portrait shots. */}
          <img
            src={shown.url}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl"
          />
          <img
            key={shown.id}
            data-testid="screensaver-photo"
            data-photo-id={shown.id}
            src={shown.url}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-contain animate-in fade-in duration-1000 motion-reduce:animate-none"
          />
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-black" />
      )}

      {!dark && (
        <div
          key={corner.name}
          data-testid="screensaver-info"
          data-corner={corner.name}
          className={cn(
            "pointer-events-none absolute inset-x-0 from-black/85 via-black/45 to-transparent px-[5vmin] animate-in fade-in duration-1000 motion-reduce:animate-none",
            corner.top
              ? "top-0 bg-gradient-to-b pt-[5vmin] pb-[14vmin]"
              : "bottom-0 bg-gradient-to-t pt-[14vmin] pb-[5vmin]",
          )}
        >
          <div
            className={cn(
              "flex flex-wrap justify-between gap-[4vmin]",
              corner.top ? "items-start" : "items-end",
              corner.right && "flex-row-reverse",
            )}
          >
            <div className={cn("drop-shadow-lg", corner.right && "text-right")}>
              <p
                data-testid="screensaver-time"
                className="text-[13vmin] leading-none font-semibold tabular-nums"
              >
                {formatTimeInZone(nowIso, timeZone)}
              </p>
              <p className="mt-[1.5vmin] text-[5vmin] leading-tight font-medium">
                {formatDayInZone(nowIso, timeZone)}
              </p>
              {current && WeatherIcon && (
                <div
                  className={cn(
                    "mt-[2vmin] flex items-center gap-[1.5vmin] text-[4.2vmin] leading-none",
                    corner.right && "justify-end",
                  )}
                >
                  <WeatherIcon
                    className="h-[5.5vmin] w-[5.5vmin]"
                    aria-hidden="true"
                  />
                  <span className="font-semibold">{current.temperature}°</span>
                  <span className="text-white/85">{current.description}</span>
                </div>
              )}
              {isLocked && lockedUntil !== null && (
                <div
                  className={cn(
                    "mt-[2vmin] inline-flex items-center gap-[1.2vmin] rounded-full bg-black/50 px-[2.5vmin] py-[0.8vmin] text-[2.8vmin] font-medium text-white/90",
                    corner.right && "justify-end",
                  )}
                >
                  <Lock className="h-[3vmin] w-[3vmin]" aria-hidden="true" />
                  <span>
                    Locked until{" "}
                    {formatTimeInZone(
                      new Date(lockedUntil).toISOString(),
                      timeZone,
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* 70% of the first size, so the photos show more (user, 2026-12-10). */}
            {birthdays.length > 0 && birthdaysMinute && (
              <section
                aria-label="Birthdays"
                className="min-w-[21vmin] rounded-[1.4vmin] bg-black/35 px-[2.1vmin] py-[1.4vmin] backdrop-blur-sm"
              >
                <h2 className="mb-[0.7vmin] flex items-center gap-[0.7vmin] text-[2.1vmin] font-semibold tracking-wide text-white/80 uppercase">
                  <Cake
                    className="h-[2.2vmin] w-[2.2vmin]"
                    aria-hidden="true"
                  />
                  Birthdays
                </h2>
                <ul className="space-y-[0.6vmin]">
                  {birthdays.map((b) => (
                    <li
                      key={b.member.id}
                      className="flex items-baseline justify-between gap-[2.1vmin] text-[2.4vmin] leading-tight"
                    >
                      <span className="font-semibold">{b.member.name}</span>
                      <span className="text-white/85">
                        {countdownLabel(b.daysUntil)}
                        {b.turning ? ` · turns ${b.turning}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      {showUnlock && isLocked && lockedUntil !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unlock screen"
          className="fixed inset-0 z-[210] flex items-center justify-center bg-black/75 p-4 text-foreground backdrop-blur-sm"
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            if (event.target === event.currentTarget) setShowUnlock(false);
          }}
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-primary" aria-hidden="true" />
                <h2 className="text-lg font-semibold">Screen is locked</h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11"
                onClick={() => setShowUnlock(false)}
              >
                Cancel
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Locked until{" "}
              {formatTimeInZone(new Date(lockedUntil).toISOString(), timeZone)}.
              Enter a parent PIN to unlock early.
            </p>
            <ParentPinPad
              prompt="Who is unlocking?"
              submitLabel="Unlock screen"
              onSubmit={async () => {
                setShowUnlock(false);
                onUnlock?.();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
