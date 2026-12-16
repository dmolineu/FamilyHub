import type { Thermostat } from "@/lib/types";

/** A thermostat heating to 71 °F, with two room sensors. */
export function aThermostat(extra: Partial<Thermostat> = {}): Thermostat {
  return {
    enabled: true,
    online: true,
    name: "Hall Thermostat",
    temperature: 69.4,
    humidity: 55,
    mode: "heat",
    modes: ["auto", "heat", "cool", "off"],
    action: "heating",
    target: 71,
    targetLow: null,
    targetHigh: null,
    preset: "temp",
    presets: ["home", "away", "sleep"],
    rooms: [
      { name: "Bedroom", temperature: 72.1 },
      { name: "Living Room", temperature: 71.7 },
    ],
    heatMin: 55,
    heatMax: 72,
    coolMin: 70,
    coolMax: 83,
    ...extra,
  };
}
