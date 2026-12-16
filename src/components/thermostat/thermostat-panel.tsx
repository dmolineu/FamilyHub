import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { ApiException, useFamilyMembers } from "@/api";
import { useChangeThermostat, useThermostat } from "@/api/hooks/use-thermostat";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { useParentSession } from "@/components/chores/parent-session";
import { Button } from "@/components/ui/button";
import { degrees, describeAction } from "@/lib/thermostat";
import type {
  Thermostat,
  ThermostatChange,
  ThermostatPreset,
} from "@/lib/types";

const MODE_NAMES: Record<string, string> = {
  auto: "Auto",
  heat: "Heat",
  cool: "Cool",
  off: "Off",
};

const PRESET_NAMES: Record<string, string> = {
  home: "Home",
  away: "Away",
  sleep: "Sleep",
  temp: "Set by hand",
  vacation: "Vacation",
  away_indefinitely: "Away until changed",
};

/**
 * Whether there may be a hold to cancel. The schedule's own periods have names only the
 * thermostat knows ("SuperOffPeak"); Home, Away and Sleep can be either, so they count.
 */
function mayBeHeld({ preset, presets }: Thermostat) {
  return !preset || preset in PRESET_NAMES || presets.includes(preset);
}

/** The second line under the reading: the hold's temperature, or the setting's name. */
function describePreset({ preset, target, targetLow, targetHigh }: Thermostat) {
  if (preset === "temp" && targetLow !== null && targetHigh !== null) {
    return `On hold at ${Math.round(targetLow)}–${degrees(targetHigh)}, set by hand`;
  }
  if (preset === "temp" && target !== null) {
    return `On hold at ${degrees(target)}, set by hand`;
  }
  return preset ? (PRESET_NAMES[preset] ?? preset) : null;
}

/** One temperature with a Cooler and a Warmer button, a whole degree a tap. */
function Stepper({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const within = (next: number) => Math.min(max, Math.max(min, next));
  return (
    <fieldset aria-label={label} className="min-w-0">
      <p className="text-center text-sm text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-center justify-center gap-4">
        <Button
          type="button"
          variant="outline"
          className="h-14 w-14 rounded-full"
          aria-label="Cooler"
          disabled={disabled || value <= min}
          onClick={() => onChange(within(Math.ceil(value) - 1))}
        >
          <Minus className="h-6 w-6" aria-hidden />
        </Button>
        <output className="min-w-20 text-center text-4xl font-semibold text-foreground">
          {Math.round(value)}
          <span aria-hidden>°</span>
        </output>
        <Button
          type="button"
          variant="outline"
          className="h-14 w-14 rounded-full"
          aria-label="Warmer"
          disabled={disabled || value >= max}
          onClick={() => onChange(within(Math.floor(value) + 1))}
        >
          <Plus className="h-6 w-6" aria-hidden />
        </Button>
      </div>
    </fieldset>
  );
}

/**
 * Picks the target; nothing is sent until "Set to", so a few taps are one change. That
 * button is always there, disabled until the pick differs (user, 2026-12-16).
 */
function TargetControl({
  thermostat,
  busy,
  onChange,
}: {
  thermostat: Thermostat;
  busy: boolean;
  onChange: (change: ThermostatChange) => void;
}) {
  const { mode, target, targetLow, targetHigh } = thermostat;
  const [draft, setDraft] = useState<{ low?: number; high?: number }>({});
  const heating = { min: thermostat.heatMin, max: thermostat.heatMax };
  const cooling = { min: thermostat.coolMin, max: thermostat.coolMax };

  if (targetLow !== null && targetHigh !== null) {
    const low = draft.low ?? targetLow;
    const high = draft.high ?? targetHigh;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap justify-center gap-x-10 gap-y-4">
          <Stepper
            label="Heat to"
            value={low}
            {...heating}
            disabled={busy}
            onChange={(value) => setDraft({ ...draft, low: value })}
          />
          <Stepper
            label="Cool to"
            value={high}
            {...cooling}
            disabled={busy}
            onChange={(value) => setDraft({ ...draft, high: value })}
          />
        </div>
        <Button
          type="button"
          className="min-h-12 w-full"
          disabled={busy || (low === targetLow && high === targetHigh)}
          onClick={() => onChange({ kind: "range", low, high })}
        >
          Set to {Math.round(low)}–{degrees(high)}
        </Button>
      </div>
    );
  }
  if (target === null) {
    return (
      <div className="space-y-4">
        {/* As tall as a Stepper, so the buttons below don't move. */}
        <p className="flex min-h-24 items-center justify-center text-center text-sm text-muted-foreground">
          Choose heat, cool or auto to set a temperature.
        </p>
        <Button type="button" className="min-h-12 w-full" disabled>
          Set
        </Button>
      </div>
    );
  }
  const value = draft.low ?? target;
  return (
    <div className="space-y-4">
      <Stepper
        label="Target"
        value={value}
        {...(mode === "cool" ? cooling : heating)}
        disabled={busy}
        onChange={(next) => setDraft({ low: next })}
      />
      <Button
        type="button"
        className="min-h-12 w-full"
        disabled={busy || value === target}
        onClick={() => onChange({ kind: "target", target: value })}
      >
        Set to {degrees(value)}
      </Button>
    </div>
  );
}

/**
 * The thermostat's readings, for anyone, and its controls, for parents (user,
 * 2026-12-15): a change asks for a parent's PIN unless one unlocked on this device in the
 * last 5 minutes or it is a parent's trusted phone. The server checks it again, and takes
 * only targets from 55 to 72 °F for heating and 70 to 83 °F for cooling.
 */
export function ThermostatPanel() {
  const { data: thermostat, isError } = useThermostat();
  const change = useChangeThermostat();
  const session = useParentSession();
  const members = useFamilyMembers();
  const [waiting, setWaiting] = useState<ThermostatChange | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (!thermostat) {
    return (
      <p className="py-6 text-sm text-muted-foreground">
        {isError ? "The thermostat couldn't be read." : "Reading…"}
      </p>
    );
  }
  if (!thermostat.online) {
    return (
      <div className="py-6">
        <p className="font-semibold text-foreground">
          The thermostat is offline
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          The hub keeps trying. The thermostat itself still works on the wall.
        </p>
      </div>
    );
  }

  const asksPin =
    !session &&
    members.some((m) => (m.role ?? "PARENT") === "PARENT" && m.hasPin);

  const send = (wanted: ThermostatChange) =>
    change.mutateAsync(wanted).then(() => setWaiting(null));

  const ask = (wanted: ThermostatChange) => {
    setProblem(null);
    if (asksPin) {
      setWaiting(wanted);
      return;
    }
    send(wanted).catch((error: unknown) =>
      setProblem(
        error instanceof ApiException && error.message
          ? error.message
          : "The thermostat didn't take that. Try again in a minute.",
      ),
    );
  };

  if (waiting) {
    return (
      <div className="space-y-3 py-4">
        <ParentPinPad
          prompt="Who is changing the thermostat?"
          submitLabel="Change it"
          onSubmit={() => send(waiting)}
        />
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full"
          onClick={() => setWaiting(null)}
        >
          Cancel
        </Button>
      </div>
    );
  }

  const busy = change.isPending;
  const { target, targetLow, targetHigh, mode, preset } = thermostat;
  return (
    <div className="space-y-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="flex items-center gap-4">
          {thermostat.temperature !== null && (
            <p className="text-5xl font-semibold leading-none text-foreground">
              {degrees(thermostat.temperature)}
            </p>
          )}
          <div>
            <p className="font-semibold text-foreground">
              {describeAction(thermostat)}
            </p>
            {thermostat.humidity !== null && (
              <p className="text-sm text-muted-foreground">
                {thermostat.humidity}% humidity
              </p>
            )}
            {preset && !thermostat.presets.includes(preset) && (
              <p className="text-sm text-muted-foreground">
                {describePreset(thermostat)}
              </p>
            )}
          </div>
        </div>
        {thermostat.rooms.length > 0 && (
          <ul className="text-sm">
            {thermostat.rooms.map((room) => (
              <li key={room.name} className="flex justify-between gap-6">
                <span className="text-muted-foreground">{room.name}</span>
                <span className="font-semibold text-foreground">
                  {room.temperature === null
                    ? "No reading"
                    : degrees(room.temperature)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* A new target, from here or elsewhere, drops what was being picked. */}
      <TargetControl
        key={`${mode} ${target} ${targetLow} ${targetHigh}`}
        thermostat={thermostat}
        busy={busy}
        onChange={ask}
      />

      <div className="flex flex-wrap gap-2">
        {thermostat.modes.map((name) => (
          <Button
            key={name}
            type="button"
            variant={name === mode ? "default" : "outline"}
            className="min-h-12 flex-1"
            aria-pressed={name === mode}
            disabled={busy}
            onClick={() => {
              if (name !== mode) ask({ kind: "mode", mode: name });
            }}
          >
            {MODE_NAMES[name] ?? name}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {thermostat.presets.map((name) => (
          <Button
            key={name}
            type="button"
            variant={name === preset ? "default" : "outline"}
            className="min-h-12 flex-1"
            aria-pressed={name === preset}
            disabled={busy}
            onClick={() =>
              ask({ kind: "preset", preset: name as ThermostatPreset })
            }
          >
            {PRESET_NAMES[name] ?? name}
          </Button>
        ))}
      </div>
      <Button
        type="button"
        variant="outline"
        className="min-h-12 w-full"
        disabled={busy || !mayBeHeld(thermostat)}
        onClick={() => ask({ kind: "preset", preset: "schedule" })}
      >
        Cancel hold, follow ecobee schedule
      </Button>

      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}
