import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Gamepad2,
  Mail,
  MessageSquare,
  Settings,
  Sparkles,
  Star,
} from "lucide-react";
import type { AlertItem } from "@/api/hooks/use-alerts";
import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores";

interface AlertsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: AlertItem[];
  ownerName: string | null;
}

function alertIcon(kind: AlertItem["kind"]) {
  switch (kind) {
    case "PENDING_APPROVALS":
      return CheckCircle2;
    case "PENDING_INBOX":
      return Mail;
    case "ACTIVE_GAME":
    case "GAMES_UNLOCKED":
      return Gamepad2;
    case "INTEGRATION_HEALTH":
      return AlertTriangle;
    case "REMAINING_CHORES":
      return CheckSquare;
    case "REWARD_GOAL_REACHED":
      return Star;
    case "LEAVING_SOON":
    case "TOMORROW_HEADS_UP":
      return CalendarClock;
    case "WALL_MESSAGES":
      return MessageSquare;
    default:
      return Sparkles;
  }
}

function severityClasses(severity: AlertItem["severity"]) {
  switch (severity) {
    case "action":
      return "border-primary/30 bg-primary/5 hover:bg-primary/10";
    case "warning":
      return "border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15";
    case "positive":
      return "border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15";
    default:
      return "border-border bg-card hover:bg-muted/60";
  }
}

export function AlertsDrawer({
  isOpen,
  onClose,
  alerts,
  ownerName,
}: AlertsDrawerProps) {
  const handleAction = (alert: AlertItem) => {
    const app = useAppStore.getState();
    onClose();
    switch (alert.action) {
      case "OPEN_APPROVALS":
        app.openApprovals();
        break;
      case "OPEN_INBOX":
        app.openSettings("accounts");
        break;
      case "OPEN_SETTINGS":
        app.openSettings("notifications");
        break;
      case "NAVIGATE_CHORES":
        app.setActiveModule("chores");
        break;
      case "NAVIGATE_REWARDS":
        app.setActiveModule("rewards");
        break;
      case "NAVIGATE_CALENDAR":
        app.setActiveModule("calendar");
        break;
      case "NAVIGATE_GAMES":
        app.setActiveModule("games");
        break;
      case "NAVIGATE_HOME":
      default:
        app.setActiveModule(null);
        break;
    }
  };

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      title={ownerName ? `Alerts for ${ownerName}` : "Family Alerts"}
      initialHeight="half"
    >
      <div className="space-y-3 pb-4">
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-10 text-center">
            <Bell className="h-8 w-8 text-muted-foreground/50" />
            <p className="text-sm font-medium text-foreground">
              All caught up!
            </p>
            <p className="text-xs text-muted-foreground">
              No pending approvals, overdue chores, or upcoming reminders right
              now.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {alerts.map((alert) => {
              const Icon = alertIcon(alert.kind);
              return (
                <li key={alert.id}>
                  <button
                    type="button"
                    onClick={() => handleAction(alert)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                      severityClasses(alert.severity),
                    )}
                  >
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background/80 text-foreground shadow-xs">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">
                        {alert.title}
                      </p>
                      {alert.detail && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {alert.detail}
                        </p>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex justify-end pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs text-muted-foreground"
            onClick={() => {
              onClose();
              useAppStore.getState().openSettings("notifications");
            }}
          >
            <Settings className="h-3.5 w-3.5" />
            Alert &amp; push settings
          </Button>
        </div>
      </div>
    </MobileSheet>
  );
}
