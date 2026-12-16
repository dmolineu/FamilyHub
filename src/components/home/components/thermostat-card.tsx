import { Thermometer } from "lucide-react";
import { useThermostat } from "@/api/hooks/use-thermostat";
import { degrees, describeAction } from "@/lib/thermostat";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores";

/**
 * Home's thermostat corner (user, 2026-12-15): how warm the house is and what the
 * thermostat is doing; a tap opens the controls. Hidden for a family without one.
 */
export function ThermostatCard({ className }: { className?: string }) {
  const { data: thermostat } = useThermostat();
  const open = useAppStore((state) => state.openThermostat);
  if (!thermostat?.enabled) return null;

  const rooms = thermostat.online
    ? thermostat.rooms.flatMap((room) =>
        room.temperature === null
          ? []
          : [`${room.name} ${degrees(room.temperature)}`],
      )
    : [];

  return (
    <section
      aria-label="Thermostat"
      className={cn(
        "relative flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card/90 p-3.5",
        className,
      )}
    >
      <Thermometer className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      {thermostat.online ? (
        <>
          {thermostat.temperature !== null && (
            <p className="text-2xl font-semibold leading-none text-foreground">
              {degrees(thermostat.temperature)}
            </p>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {describeAction(thermostat)}
            </p>
            {rooms.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {rooms.join(" · ")}
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="text-sm font-semibold text-foreground">
          The thermostat is offline
        </p>
      )}
      <button
        type="button"
        onClick={open}
        aria-label="Open the thermostat"
        className="absolute inset-0 rounded-2xl transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </section>
  );
}
