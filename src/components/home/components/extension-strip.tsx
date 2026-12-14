import {
  AlertTriangle,
  BatteryMedium,
  Droplet,
  Info,
  type LucideIcon,
  Plug,
  Power,
  Thermometer,
  Waves,
} from "lucide-react";
import { useExtensionFeed } from "@/api/hooks/use-extensions";
import type { ExtensionIcon, ExtensionWidget } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<ExtensionIcon, LucideIcon> = {
  pool: Waves,
  battery: BatteryMedium,
  plug: Plug,
  power: Power,
  thermometer: Thermometer,
  water: Droplet,
  info: Info,
  alert: AlertTriangle,
};

const TONE_CLASS: Record<ExtensionWidget["tone"], string> = {
  ok: "border-border bg-card",
  warn: "border-amber-400/60 bg-amber-50 dark:bg-amber-950/40",
  alert: "border-destructive/60 bg-destructive/10",
};

/**
 * Home-lab tiles (pool pump, UPS, ...) and their notices on the wall's Home view.
 * Shows nothing until a script has sent something, so a family without the home-lab
 * scripts never sees an empty box.
 */
export function ExtensionStrip() {
  const { data } = useExtensionFeed();
  const widgets = data?.widgets ?? [];
  const notices = data?.notices ?? [];
  if (widgets.length === 0 && notices.length === 0) return null;

  return (
    <section aria-label="Home lab" className="flex flex-col gap-3">
      {notices.map((notice) => (
        <div
          key={`${notice.source}/${notice.key}`}
          role={notice.severity === "high" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-3 rounded-lg border px-4 py-3",
            notice.severity === "high"
              ? "border-destructive/60 bg-destructive/10"
              : "border-border bg-card",
          )}
        >
          {notice.severity === "high" ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          ) : (
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0">
            <p className="font-semibold text-foreground">{notice.title}</p>
            {notice.body && (
              <p className="text-sm text-muted-foreground">{notice.body}</p>
            )}
          </div>
        </div>
      ))}
      {widgets.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
          {widgets.map((widget) => {
            const Icon = ICONS[widget.icon] ?? Info;
            return (
              <li
                key={`${widget.source}/${widget.key}`}
                data-tone={widget.tone}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-4 py-3",
                  TONE_CLASS[widget.tone] ?? TONE_CLASS.ok,
                )}
              >
                <Icon className="h-6 w-6 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium uppercase text-muted-foreground">
                    {widget.title}
                  </p>
                  <p className="truncate text-lg font-semibold text-foreground">
                    {widget.value}
                  </p>
                  {widget.detail && (
                    <p className="truncate text-xs text-muted-foreground">
                      {widget.detail}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
