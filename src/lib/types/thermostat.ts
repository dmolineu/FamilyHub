export type ThermostatMode = "auto" | "heat" | "cool" | "off";
/** A comfort setting the hub offers, or the thermostat's own schedule. */
export type ThermostatPreset = "home" | "away" | "sleep" | "schedule";

export interface ThermostatRoom {
  name: string;
  /** Null when the room's sensor gives no reading. */
  temperature: number | null;
}

/** The household's thermostat, in °F. */
export interface Thermostat {
  /** False for a family without one; nothing else means anything then. */
  enabled: boolean;
  /** False when the thermostat, or what it is reached through, doesn't answer. */
  online: boolean;
  name: string | null;
  temperature: number | null;
  humidity: number | null;
  mode: string | null;
  modes: string[];
  /** What it is doing: heating, cooling, idle, fan or drying. */
  action: string | null;
  /** The target when heating or cooling. */
  target: number | null;
  /** Auto: heats below the low one, cools above the high one. */
  targetLow: number | null;
  targetHigh: number | null;
  /** The comfort setting in force; "temp" for a temperature set by hand. */
  preset: string | null;
  presets: string[];
  rooms: ThermostatRoom[];
  /** The targets the hub accepts, for heating and for cooling. */
  heatMin: number;
  heatMax: number;
  coolMin: number;
  coolMax: number;
}

/** One change; the server takes each only with a parent's unlock. */
export type ThermostatChange =
  | { kind: "target"; target: number }
  | { kind: "range"; low: number; high: number }
  | { kind: "mode"; mode: string }
  | { kind: "preset"; preset: ThermostatPreset };
