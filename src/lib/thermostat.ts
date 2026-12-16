import type { Thermostat } from "@/lib/types";

/** "71°": whole degrees, as the thermostat's own screen shows them. */
export function degrees(value: number): string {
  return `${Math.round(value)}°`;
}

/** What the thermostat is doing, e.g. "Heating to 71°" or "Holding 66–75°". */
export function describeAction(t: Thermostat): string {
  if (t.mode === "off") return "Off";
  const auto = t.targetLow !== null && t.targetHigh !== null;
  const heatTo = t.targetLow ?? t.target;
  const coolTo = t.targetHigh ?? t.target;
  if (t.action === "heating" && heatTo !== null) {
    return `Heating to ${degrees(heatTo)}`;
  }
  if (t.action === "cooling" && coolTo !== null) {
    return `Cooling to ${degrees(coolTo)}`;
  }
  if (auto && heatTo !== null && coolTo !== null) {
    return `Holding ${Math.round(heatTo)}–${degrees(coolTo)}`;
  }
  return t.target !== null ? `Holding ${degrees(t.target)}` : "On";
}
