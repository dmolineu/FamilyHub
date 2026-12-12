import { format } from "date-fns";
import {
  Droplets,
  Loader2,
  MapPin,
  Plus,
  Star,
  Sun,
  Trash2,
  Wind,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
  useAddWeatherPlace,
  useMakeDefaultWeatherPlace,
  useRemoveWeatherPlace,
  useWeatherDetail,
  useWeatherPlaces,
} from "@/api";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { format24hTo12h, parseLocalDate } from "@/lib/time-utils";
import type {
  WeatherDetail,
  WeatherDetailDay,
  WeatherHour,
  WeatherPlace,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { weatherIcon } from "@/lib/weather-icons";

/** A place's key on this screen: its id, or "default" for the family's own. */
type PlaceKey = string;
const DEFAULT_KEY = "default";

function keyOf(place: WeatherPlace): PlaceKey {
  return place.id ?? DEFAULT_KEY;
}

/** What the panel under the tabs is doing: nothing, or one parent step. */
type Step =
  | { kind: "idle" }
  | { kind: "add-query" }
  | { kind: "add-pin"; query: string }
  | { kind: "make-default"; place: WeatherPlace }
  | { kind: "remove"; place: WeatherPlace };

/** The usual UV scale's words, so a number means something at a glance. */
function uvLabel(index: number): string {
  if (index <= 2) return "Low";
  if (index <= 5) return "Moderate";
  if (index <= 7) return "High";
  if (index <= 10) return "Very high";
  return "Extreme";
}

/** "Now" for the first hour, then "4 PM": the place's own clock, never shifted. */
function hourLabel(hour: WeatherHour, index: number): string {
  if (index === 0) return "Now";
  const h = Number.parseInt(hour.time.slice(11, 13), 10);
  return `${h % 12 || 12} ${h >= 12 ? "PM" : "AM"}`;
}

/** "07:40:00" → "7:40 AM"; a polar day has no sunrise. */
function clockTime(time: string | null): string {
  return time ? format24hTo12h(time.slice(0, 5)) : "—";
}

/**
 * The Weather screen (user, 2026-12-11): every tracked place as a tab, the
 * family's default first, each with conditions now, the next 24 hours, the
 * next 7 days and the sun. Looking is open to all; adding a place, removing
 * one or making one the default asks for a parent's PIN, like Settings. The
 * default is the family's own weather location, which the Home card and the
 * screensaver show.
 */
export function WeatherView() {
  const places = useWeatherPlaces();
  const list = places.data?.data ?? [];
  const [selected, setSelected] = useState<PlaceKey | null>(null);
  const [step, setStep] = useState<Step>({ kind: "idle" });

  // Start on the default (or the first place), and fall back to it when the
  // chosen place is gone, as after a remove.
  const current =
    list.find((place) => keyOf(place) === selected) ??
    list.find((place) => place.isDefault) ??
    list[0];

  useEffect(() => {
    if (current && keyOf(current) !== selected) setSelected(keyOf(current));
  }, [current, selected]);

  const detail = useWeatherDetail(current?.id ?? null, current !== undefined);

  const choose = (place: WeatherPlace) => {
    setSelected(keyOf(place));
    setStep({ kind: "idle" });
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[24px] leading-8 font-semibold text-foreground">
            Weather
          </h1>
          {list.length > 0 && step.kind === "idle" && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setStep({ kind: "add-query" })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a place
            </Button>
          )}
        </div>

        {places.isLoading && (
          <p className="text-sm text-muted-foreground">Loading places…</p>
        )}

        {places.isError && (
          <p role="alert" className="text-sm text-destructive">
            Could not load the places. Try again in a moment.
          </p>
        )}

        {places.isSuccess && list.length === 0 && step.kind === "idle" && (
          <div className="rounded-xl border border-border bg-card p-6 text-center">
            <MapPin
              className="mx-auto h-8 w-8 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm text-muted-foreground">
              No places yet. Add one, such as a city and state or a ZIP code, to
              see its weather.
            </p>
            <Button
              type="button"
              className="mt-4 min-h-11"
              onClick={() => setStep({ kind: "add-query" })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a place
            </Button>
          </div>
        )}

        <ParentStep
          step={step}
          onCancel={() => setStep({ kind: "idle" })}
          onNext={(query) => setStep({ kind: "add-pin", query })}
          onAdded={(place) => {
            setSelected(keyOf(place));
            setStep({ kind: "idle" });
          }}
          onMadeDefault={() => {
            setSelected(DEFAULT_KEY);
            setStep({ kind: "idle" });
          }}
          onRemoved={() => {
            setSelected(DEFAULT_KEY);
            setStep({ kind: "idle" });
          }}
        />

        {current && (
          <PlaceForecast
            place={current}
            detail={detail.data?.data}
            isLoading={detail.isLoading}
            isError={detail.isError}
            canChange={step.kind === "idle"}
            onMakeDefault={() =>
              setStep({ kind: "make-default", place: current })
            }
            onRemove={() => setStep({ kind: "remove", place: current })}
          />
        )}

        {current && list.length > 1 && (
          <OtherPlaces
            places={list.filter((place) => keyOf(place) !== keyOf(current))}
            onChoose={choose}
          />
        )}
      </div>
    </div>
  );
}

/** The parent steps: typing a place to add, then the PIN for add, default or remove. */
function ParentStep({
  step,
  onCancel,
  onNext,
  onAdded,
  onMadeDefault,
  onRemoved,
}: {
  step: Step;
  onCancel: () => void;
  onNext: (query: string) => void;
  onAdded: (place: WeatherPlace) => void;
  onMadeDefault: () => void;
  onRemoved: () => void;
}) {
  const add = useAddWeatherPlace();
  const makeDefault = useMakeDefaultWeatherPlace();
  const remove = useRemoveWeatherPlace();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (step.kind === "add-query") setQuery("");
  }, [step.kind]);

  if (step.kind === "idle") return null;

  const shell = "space-y-3 rounded-xl border border-border bg-card p-4";
  const cancel = (
    <Button
      type="button"
      variant="ghost"
      className="min-h-11 w-full"
      onClick={onCancel}
    >
      Cancel
    </Button>
  );

  if (step.kind === "add-query") {
    const submit = (event: FormEvent) => {
      event.preventDefault();
      if (query.trim()) onNext(query.trim());
    };
    return (
      <form className={shell} onSubmit={submit}>
        <div className="space-y-1.5">
          <Label htmlFor="weather-place-query">
            City and state, or ZIP code
          </Label>
          <Input
            id="weather-place-query"
            value={query}
            maxLength={120}
            autoComplete="off"
            placeholder="Omaha, NE"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <Button
          type="submit"
          className="min-h-11 w-full"
          disabled={!query.trim()}
        >
          Next
        </Button>
        {cancel}
      </form>
    );
  }

  if (step.kind === "add-pin") {
    return (
      <div className={shell}>
        <p className="text-sm">
          Adding <span className="font-semibold">{step.query}</span>
        </p>
        <ParentPinPad
          prompt="Who is adding a place?"
          submitLabel="Add place"
          onSubmit={async (approverMemberId, pin) => {
            const response = await add.mutateAsync({
              query: step.query,
              approverMemberId,
              pin,
            });
            onAdded(response.data);
          }}
        />
        {cancel}
      </div>
    );
  }

  const place = step.place;
  const id = place.id;
  if (!id) return null;

  if (step.kind === "make-default") {
    return (
      <div className={shell}>
        <p className="text-sm text-muted-foreground">
          The Home screen and the screensaver show the default place.{" "}
          {place.name} takes its place; the old default stays on this screen.
        </p>
        <ParentPinPad
          prompt={`Who is making ${place.name} the default?`}
          submitLabel="Make default"
          onSubmit={async (approverMemberId, pin) => {
            await makeDefault.mutateAsync({ id, approverMemberId, pin });
            onMadeDefault();
          }}
        />
        {cancel}
      </div>
    );
  }

  return (
    <div className={shell}>
      <ParentPinPad
        prompt={`Who is removing ${place.name}?`}
        submitLabel="Remove place"
        onSubmit={async (approverMemberId, pin) => {
          await remove.mutateAsync({ id, approverMemberId, pin });
          onRemoved();
        }}
      />
      {cancel}
    </div>
  );
}

/**
 * Each point of the compass as degrees, so the wind dial can mark where the
 * wind comes from.
 */
const COMPASS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW",
];

/** Ticks in a day's low-to-high bar. */
const BAR_TICKS = 20;

/**
 * A temperature's colour (°F), cold blue to hot red, fixed whatever the
 * theme: the colour means the temperature, as on the forecast the family
 * pointed at (user, 2026-12-11).
 */
export function tempColour(fahrenheit: number): string {
  if (fahrenheit <= 32) return "#3b82f6";
  if (fahrenheit <= 45) return "#38bdf8";
  if (fahrenheit <= 55) return "#2dd4bf";
  if (fahrenheit <= 65) return "#84cc16";
  if (fahrenheit <= 75) return "#facc15";
  if (fahrenheit <= 85) return "#fb923c";
  return "#ef4444";
}

/** A day's chance of rain: nothing when unknown, "<10%" when small. */
function rainChance(chance: number | null): string {
  if (chance === null) return "";
  return chance < 10 ? "<10%" : `${chance}%`;
}

/** "Friday, December 11, 4:16 PM" at the place, in its own time zone. */
function placeDateTime(iso: string, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.weekday}, ${parts.month} ${parts.day}, ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
}

/** Minutes since midnight of a "07:40:00" time. */
function minutesOf(time: string): number {
  return (
    Number.parseInt(time.slice(0, 2), 10) * 60 +
    Number.parseInt(time.slice(3, 5), 10)
  );
}

/** "FRI" for a forecast day. */
function weekday(day: WeatherDetailDay): string {
  return format(parseLocalDate(day.date), "EEE").toUpperCase();
}

/** One place in full: now, wind and sun, the coming days, then the hours and details. */
function PlaceForecast({
  place,
  detail,
  isLoading,
  isError,
  canChange,
  onMakeDefault,
  onRemove,
}: {
  place: WeatherPlace;
  detail: WeatherDetail | null | undefined;
  isLoading: boolean;
  isError: boolean;
  canChange: boolean;
  onMakeDefault: () => void;
  onRemove: () => void;
}) {
  return (
    <section aria-labelledby="weather-place-heading" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2
            id="weather-place-heading"
            className="text-2xl font-semibold text-foreground"
          >
            {place.name}
          </h2>
          {place.isDefault && (
            <Star
              className="h-5 w-5 fill-current text-primary"
              aria-label="Default"
            />
          )}
        </div>
        {!place.isDefault && canChange && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={onMakeDefault}
            >
              <Star className="h-4 w-4" aria-hidden="true" />
              Make default
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={onRemove}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Remove
            </Button>
          </div>
        )}
      </div>

      {isLoading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading the forecast…
        </p>
      )}
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          The weather service is not answering right now. Try again in a few
          minutes.
        </p>
      )}
      {detail && <Forecast detail={detail} placeName={place.name} />}
    </section>
  );
}

function localZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * The forecast laid out like the phone forecast the family pointed at (user,
 * 2026-12-11): the time at the place, the temperature big beside the sky,
 * one row of wind, the sun's day and humidity, then a row per coming day.
 * The hourly strip and the other details follow, so nothing was lost. The
 * colours are the theme's, but for the temperature bars.
 */
function Forecast({
  detail,
  placeName,
}: {
  detail: WeatherDetail;
  placeName: string;
}) {
  const { current } = detail;
  const today = detail.daily[0];
  const NowIcon = weatherIcon(current.weatherCode, current.isDay);

  return (
    <div className="space-y-5">
      <div className="text-center">
        <p className="text-lg font-medium text-foreground">
          {placeDateTime(detail.updatedAt, detail.timezone)}
        </p>
        {detail.timezone !== localZone() && (
          <p className="text-xs text-muted-foreground">
            Times are local to {placeName}
          </p>
        )}
      </div>

      <section
        aria-label="Now"
        className="grid grid-cols-2 items-center gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
      >
        <div className="text-center">
          <p className="leading-none text-foreground">
            <span className="text-8xl font-light tabular-nums">
              {current.temperature}
            </span>
            <span className="align-top text-3xl">°F</span>
          </p>
          <p className="mt-3 text-lg text-foreground">
            Feels like {current.feelsLike}°
          </p>
        </div>
        <div className="flex flex-col items-center gap-2 text-center">
          <NowIcon className="h-24 w-24 text-primary" aria-hidden="true" />
          <p className="text-lg text-foreground">{current.description}</p>
        </div>
      </section>

      <section
        aria-label="Wind, sun and humidity"
        className="grid grid-cols-[1fr_1.6fr_1fr] items-end gap-3 rounded-xl border border-border bg-card px-4 py-5 shadow-sm"
      >
        <WindDial speed={current.windSpeed} direction={current.windDirection} />
        <SunArc
          sunrise={today?.sunrise ?? null}
          sunset={today?.sunset ?? null}
          now={detail.updatedAt}
          timeZone={detail.timezone}
        />
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="text-3xl tabular-nums text-foreground">
            {current.humidity}%
          </span>
          <span className="text-base text-foreground">Humidity</span>
        </div>
      </section>

      <section
        aria-label="Coming days"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      >
        <DayList days={detail.daily} />
      </section>

      <section
        aria-label="Next 24 hours"
        className="rounded-xl border border-border bg-card p-4 shadow-sm"
      >
        <h3 className="mb-3 text-sm font-semibold text-muted-foreground">
          Next 24 hours
        </h3>
        <ul className="flex gap-2 overflow-x-auto pb-2">
          {detail.hourly.map((hour, index) => {
            const Icon = weatherIcon(hour.weatherCode, hour.isDay);
            return (
              <li
                key={hour.time}
                className="flex min-w-16 flex-col items-center gap-1 rounded-lg px-2 py-2 text-center"
              >
                <span className="text-xs font-semibold text-muted-foreground">
                  {hourLabel(hour, index)}
                </span>
                <Icon
                  className="h-6 w-6 text-foreground"
                  aria-label={hour.description}
                />
                <span className="text-sm font-medium text-foreground">
                  {hour.temperature}°
                </span>
                {hour.precipitationChance !== null && (
                  <span className="text-xs text-sky-600 dark:text-sky-400">
                    {hour.precipitationChance}%
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section
        aria-label="Details"
        className="rounded-xl border border-border bg-card p-4 shadow-sm"
      >
        <dl className="grid grid-cols-3 gap-x-4 gap-y-3">
          <Detail icon={Sun} label="UV index">
            {current.uvIndex} {uvLabel(current.uvIndex)}
          </Detail>
          <Detail icon={Wind} label="Gusts">
            {current.windGusts} mph
          </Detail>
          <Detail
            icon={Droplets}
            label="Rain today"
            note={today ? `${today.precipitationSum} in` : undefined}
          >
            {today?.precipitationChance ?? 0}%
          </Detail>
        </dl>
      </section>
    </div>
  );
}

/** The wind's speed in a ring, with a notch where it blows from. */
function WindDial({ speed, direction }: { speed: number; direction: string }) {
  const index = COMPASS.indexOf(direction);
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <span
        role="img"
        aria-label={`Wind ${speed} mph from the ${direction}`}
        className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-muted-foreground/60 text-lg tabular-nums text-foreground"
      >
        {speed}
        {index >= 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-0"
            style={{ transform: `rotate(${index * 22.5}deg)` }}
          >
            <span className="absolute -top-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-muted-foreground" />
          </span>
        )}
      </span>
      <span className="text-base text-foreground">
        Wind <span className="text-sm text-muted-foreground">mph</span>
      </span>
    </div>
  );
}

/**
 * The sun's day as an arc from sunrise to sunset, with the sun where it is
 * now and the day's length inside. A polar day or night shows dashes.
 */
function SunArc({
  sunrise,
  sunset,
  now,
  timeZone,
}: {
  sunrise: string | null;
  sunset: string | null;
  now: string;
  timeZone: string;
}) {
  const rise = sunrise ? minutesOf(sunrise) : null;
  const set = sunset ? minutesOf(sunset) : null;
  const length = rise !== null && set !== null ? set - rise : null;
  const nowParts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(now));
  const nowMinutes = minutesOf(nowParts);
  const fraction =
    rise !== null && length !== null && length > 0
      ? (nowMinutes - rise) / length
      : null;
  const up = fraction !== null && fraction >= 0 && fraction <= 1;
  // The arc is a half circle of radius 40 centred at (50, 48).
  const angle = up ? Math.PI * (1 - (fraction ?? 0)) : 0;
  const sunX = 50 + 40 * Math.cos(angle);
  const sunY = 48 - 40 * Math.sin(angle);

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-48">
        <svg viewBox="0 0 100 52" className="w-full" aria-hidden="true">
          <path
            d="M 10 48 A 40 40 0 0 1 90 48"
            fill="none"
            className="stroke-amber-400"
            strokeWidth="1.5"
          />
          {up && (
            <circle cx={sunX} cy={sunY} r="4.5" className="fill-amber-400" />
          )}
        </svg>
        <span className="absolute inset-x-0 top-[45%] text-center text-base text-foreground">
          {length !== null ? (
            <>
              {Math.floor(length / 60)} h {length % 60} min
            </>
          ) : (
            "—"
          )}
        </span>
      </div>
      <div className="flex w-full max-w-56 justify-between text-sm text-foreground">
        <span>{clockTime(sunrise)}</span>
        <span>{clockTime(sunset)}</span>
      </div>
    </div>
  );
}

function Detail({
  icon: Icon,
  label,
  note,
  children,
}: {
  icon: typeof Sun;
  label: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </dt>
      <dd className="text-base font-semibold text-foreground">{children}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

/**
 * A row per coming day: the day and date, the sky, the high, the low-to-high
 * bar and the chance of rain. Each bar is a row of ticks over the whole
 * forecast's range, lit in the temperature's colour between that day's low
 * and high, so warm and cold days stand out.
 */
function DayList({ days }: { days: WeatherDetailDay[] }) {
  const rangeLow = Math.min(...days.map((day) => day.low));
  const rangeHigh = Math.max(...days.map((day) => day.high));
  const span = Math.max(rangeHigh - rangeLow, 1);

  return (
    <ul className="divide-y divide-border">
      {days.map((day) => {
        const Icon = weatherIcon(day.weatherCode, true);
        const lowAt = ((day.low - rangeLow) / span) * 100;
        const highAt = ((day.high - rangeLow) / span) * 100;
        return (
          <li
            key={day.date}
            className="grid grid-cols-[3rem_2.5rem_3.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 px-4 py-3 sm:grid-cols-[3.5rem_3rem_5rem_minmax(0,1fr)_4rem] sm:gap-4"
          >
            <span className="leading-tight">
              <span className="block text-base font-semibold text-foreground">
                {weekday(day)}
              </span>
              <span className="block text-base text-muted-foreground">
                {Number.parseInt(day.date.slice(8, 10), 10)}
              </span>
            </span>
            <Icon className="h-9 w-9 text-primary" aria-hidden="true" />
            <span className="text-3xl font-light tabular-nums text-foreground">
              {day.high}°
            </span>
            <span
              role="img"
              aria-label={`${day.description}, low ${day.low}°, high ${day.high}°`}
              className="block"
            >
              <span className="relative block h-5 text-sm tabular-nums text-foreground">
                <span
                  className="absolute -translate-x-1/2"
                  style={{ left: `${Math.max(lowAt, 6)}%` }}
                >
                  {day.low}°
                </span>
                <span
                  className="absolute -translate-x-1/2"
                  style={{ left: `${Math.min(highAt, 94)}%` }}
                >
                  {day.high}°
                </span>
              </span>
              <span className="mt-1 flex gap-[2px]">
                {Array.from({ length: BAR_TICKS }, (_, i) => {
                  const temp = rangeLow + ((i + 0.5) / BAR_TICKS) * span;
                  const lit =
                    temp >= day.low - span / BAR_TICKS / 2 &&
                    temp <= day.high + span / BAR_TICKS / 2;
                  return (
                    <span
                      key={i}
                      className={cn(
                        "h-1.5 flex-1 rounded-[1px]",
                        !lit && "bg-muted-foreground/30",
                      )}
                      style={
                        lit ? { backgroundColor: tempColour(temp) } : undefined
                      }
                    />
                  );
                })}
              </span>
            </span>
            <span className="text-right text-base tabular-nums text-muted-foreground">
              {rainChance(day.precipitationChance)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The places not on show, as cards in a row at the bottom: each with its
 * temperature now and its next two days. Tapping one puts it on show (user,
 * 2026-12-11: cards, as on the family's phone forecast, instead of tabs).
 */
function OtherPlaces({
  places,
  onChoose,
}: {
  places: WeatherPlace[];
  onChoose: (place: WeatherPlace) => void;
}) {
  return (
    <section aria-label="Other places" className="space-y-3">
      <h3 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
        Other places
      </h3>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {places.map((place) => (
          <PlaceCard key={keyOf(place)} place={place} onChoose={onChoose} />
        ))}
      </div>
    </section>
  );
}

function PlaceCard({
  place,
  onChoose,
}: {
  place: WeatherPlace;
  onChoose: (place: WeatherPlace) => void;
}) {
  const detail = useWeatherDetail(place.id).data?.data;
  const NowIcon = detail
    ? weatherIcon(detail.current.weatherCode, detail.current.isDay)
    : null;
  return (
    <button
      type="button"
      aria-label={`Show ${place.name}`}
      onClick={() => onChoose(place)}
      className="flex w-64 shrink-0 flex-col gap-2 rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:bg-muted active:scale-[0.98]"
    >
      <span className="flex items-center gap-1.5 text-base text-muted-foreground">
        <span className="truncate">{place.name}</span>
        {place.isDefault && (
          <Star
            className="h-3.5 w-3.5 shrink-0 fill-current text-primary"
            aria-label="Default"
          />
        )}
      </span>
      {detail && NowIcon ? (
        <>
          <span className="flex items-center justify-between">
            <span className="text-4xl font-light tabular-nums text-foreground">
              {detail.current.temperature}°
            </span>
            <NowIcon className="h-10 w-10 text-primary" aria-hidden="true" />
          </span>
          {detail.daily.slice(0, 2).map((day) => {
            const Icon = weatherIcon(day.weatherCode, true);
            return (
              <span
                key={day.date}
                className="grid grid-cols-[2.5rem_1.5rem_1fr] items-center gap-2 text-sm text-foreground"
              >
                <span className="font-semibold">{weekday(day)}</span>
                <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                <span className="text-right tabular-nums">
                  {day.high}° / {day.low}°
                </span>
              </span>
            );
          })}
        </>
      ) : (
        <Loader2
          className="h-5 w-5 animate-spin text-muted-foreground"
          aria-hidden="true"
        />
      )}
    </button>
  );
}
