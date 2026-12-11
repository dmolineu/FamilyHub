import { format } from "date-fns";
import {
  Droplets,
  Loader2,
  MapPin,
  Plus,
  Star,
  Sun,
  Sunrise,
  Sunset,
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

function dayLabel(day: WeatherDetailDay, index: number): string {
  return index === 0 ? "Today" : format(parseLocalDate(day.date), "EEE");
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

        {list.length > 0 && (
          <div
            role="tablist"
            aria-label="Places"
            className="flex gap-2 overflow-x-auto pb-1"
          >
            {list.map((place) => {
              const isSelected = current && keyOf(place) === keyOf(current);
              return (
                <button
                  key={keyOf(place)}
                  type="button"
                  role="tab"
                  aria-selected={isSelected ? "true" : "false"}
                  onClick={() => choose(place)}
                  className={cn(
                    "flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors",
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-muted",
                  )}
                >
                  {place.isDefault && (
                    <Star
                      className="h-3.5 w-3.5 fill-current"
                      aria-label="Default"
                    />
                  )}
                  {place.name}
                </button>
              );
            })}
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

/** One place in full: now, details, the next hours and the next days. */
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
    <section aria-labelledby="weather-place-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="weather-place-heading"
            className="text-xl font-semibold text-foreground"
          >
            {place.name}
          </h2>
          {detail && (
            <p className="text-xs text-muted-foreground">
              Updated {format(new Date(detail.updatedAt), "h:mm a")}
              {detail.timezone !== localZone() &&
                ` · times are local to ${place.name}`}
            </p>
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
      {detail && <Forecast detail={detail} />}
    </section>
  );
}

function localZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function Forecast({ detail }: { detail: WeatherDetail }) {
  const { current } = detail;
  const today = detail.daily[0];
  const NowIcon = weatherIcon(current.weatherCode, current.isDay);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section
        aria-label="Now"
        className="flex items-center gap-5 rounded-xl border border-border bg-card p-5 shadow-sm"
      >
        <NowIcon
          className="h-16 w-16 shrink-0 text-foreground"
          aria-hidden="true"
        />
        <div>
          <p className="text-6xl leading-none font-semibold text-foreground">
            {current.temperature}°
          </p>
          <p className="mt-2 text-lg font-medium text-foreground">
            {current.description}
          </p>
          <p className="text-sm text-muted-foreground">
            Feels like {current.feelsLike}°
            {today && ` · H ${today.high}° L ${today.low}°`}
          </p>
        </div>
      </section>

      <section
        aria-label="Details"
        className="rounded-xl border border-border bg-card p-4 shadow-sm"
      >
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Detail icon={Droplets} label="Humidity">
            {current.humidity}%
          </Detail>
          <Detail
            icon={Wind}
            label="Wind"
            note={`Gusts ${current.windGusts} mph`}
          >
            {current.windSpeed} mph {current.windDirection}
          </Detail>
          <Detail icon={Sun} label="UV index">
            {current.uvIndex} {uvLabel(current.uvIndex)}
          </Detail>
          <Detail
            icon={Droplets}
            label="Rain today"
            note={today ? `${today.precipitationSum} in` : undefined}
          >
            {today?.precipitationChance ?? 0}%
          </Detail>
          <Detail icon={Sunrise} label="Sunrise">
            {clockTime(today?.sunrise ?? null)}
          </Detail>
          <Detail icon={Sunset} label="Sunset">
            {clockTime(today?.sunset ?? null)}
          </Detail>
        </dl>
      </section>

      <section
        aria-label="Next 24 hours"
        className="rounded-xl border border-border bg-card p-4 shadow-sm lg:col-span-2"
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
        aria-label="Next 7 days"
        className="rounded-xl border border-border bg-card p-4 shadow-sm lg:col-span-2"
      >
        <h3 className="mb-2 text-sm font-semibold text-muted-foreground">
          Next 7 days
        </h3>
        <DayList days={detail.daily} />
      </section>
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

/** Each day's low-to-high as a bar on the week's whole range, so warm and cold days stand out. */
function DayList({ days }: { days: WeatherDetailDay[] }) {
  const weekLow = Math.min(...days.map((day) => day.low));
  const weekHigh = Math.max(...days.map((day) => day.high));
  const span = Math.max(weekHigh - weekLow, 1);

  return (
    <ul className="divide-y divide-border">
      {days.map((day, index) => {
        const Icon = weatherIcon(day.weatherCode, true);
        const left = ((day.low - weekLow) / span) * 100;
        const width = ((day.high - day.low) / span) * 100;
        return (
          <li
            key={day.date}
            className="grid grid-cols-[3.5rem_1.75rem_minmax(0,1fr)_3rem] items-center gap-3 py-2.5 sm:grid-cols-[4rem_2rem_minmax(0,10rem)_3rem_minmax(0,1fr)]"
          >
            <span className="text-sm font-semibold text-foreground">
              {dayLabel(day, index)}
            </span>
            <Icon className="h-6 w-6 text-foreground" aria-hidden="true" />
            <span className="truncate text-sm text-muted-foreground">
              {day.description}
            </span>
            <span className="text-right text-xs text-sky-600 dark:text-sky-400">
              {day.precipitationChance !== null
                ? `${day.precipitationChance}%`
                : ""}
            </span>
            <span className="col-span-4 flex items-center gap-2 text-sm sm:col-span-1">
              <span className="w-9 text-right text-muted-foreground">
                {day.low}°
              </span>
              <span className="relative h-1.5 flex-1 rounded-full bg-muted">
                <span
                  className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-400 to-amber-400"
                  style={{ left: `${left}%`, width: `${Math.max(width, 4)}%` }}
                />
              </span>
              <span className="w-9 font-medium text-foreground">
                {day.high}°
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
