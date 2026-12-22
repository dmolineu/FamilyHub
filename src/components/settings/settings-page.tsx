import { ArrowLeft } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { useUnsavedChangesGuard } from "@/components/ui/unsaved-changes-dialog";
import { useIsMobile } from "@/hooks";
import { cn } from "@/lib/utils";
import { type ModuleType, useAppStore } from "@/stores";
import { BackupTab } from "./backup-tab";
import { DevicesSection } from "./devices-section";
import { FamilyInboxSection } from "./family-inbox-section";
import { FamilyTab } from "./family-tab";
import { HomeStripTilesSection } from "./home-strip-tiles-section";
import { NotificationsTab } from "./notifications-tab";
import { ParentLock } from "./parent-lock";
import { PhotoSourceSection } from "./photo-source-section";
import { PhotoStorageSection } from "./photo-storage-section";
import { ScreenTab } from "./screen-tab";
import { SignInPasswordSection } from "./sign-in-password-section";
import { WeatherSportsTab } from "./weather-sports-tab";

type SettingsSectionId =
  | "family"
  | "home"
  | "screen"
  | "notifications"
  | "weather"
  | "photos"
  | "accounts"
  | "backup";

const SECTIONS: ReadonlyArray<{ id: SettingsSectionId; label: string }> = [
  { id: "family", label: "Family" },
  { id: "home", label: "Home page" },
  { id: "screen", label: "This screen" },
  { id: "notifications", label: "Alerts" },
  { id: "weather", label: "Weather" },
  { id: "photos", label: "Photos" },
  { id: "accounts", label: "Accounts" },
  { id: "backup", label: "Backup" },
];

interface SettingsPageProps {
  /** The section to open on; Family when absent or unknown. */
  initialTab?: string;
  /** Leaves the page (Back, or after a family reset). */
  onClose: () => void;
}

/**
 * Every setting on one page of its own, behind one parent PIN (user,
 * 2026-12-21: the floating panel closed on a stray tap outside it and had grown
 * crowded). A list of sections runs down the left (across the top on a phone);
 * the chosen one fills the rest. Nothing outside it closes it: only Back, or
 * going to another page, leaves, and either asks first while a family name,
 * weather place or new password is half typed. The wall's idle return to Home
 * still leaves it (user, 2026-12-21), dropping any half-typed change.
 *
 * All sections stay mounted while it shows, so a half-typed entry in one
 * survives a look at another.
 */
export function SettingsPage({ initialTab, onClose }: SettingsPageProps) {
  const [tab, setTab] = useState<SettingsSectionId>(() =>
    SECTIONS.some((s) => s.id === initialTab)
      ? (initialTab as SettingsSectionId)
      : "family",
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // A link to a section while the page already shows (an alert's "Fix it").
  useEffect(() => {
    if (initialTab && SECTIONS.some((s) => s.id === initialTab)) {
      setTab(initialTab as SettingsSectionId);
    }
  }, [initialTab]);

  // Unsaved drafts: the family name, a weather location and a new password.
  // Remounting their sections (a new key) is how a discard clears them.
  const [familyDirty, setFamilyDirty] = useState(false);
  const [weatherDirty, setWeatherDirty] = useState(false);
  const [passwordDirty, setPasswordDirty] = useState(false);
  const [draftsKey, setDraftsKey] = useState(0);
  const isDirty = familyDirty || weatherDirty || passwordDirty;
  const forgetDrafts = () => {
    setFamilyDirty(false);
    setWeatherDirty(false);
    setPasswordDirty(false);
  };

  // Where a guarded leave was going: Back (onClose) or another page.
  const isMobile = useIsMobile();
  const leavingTo = useRef<{ module: ModuleType | null } | null>(null);
  const leave = useCallback(() => {
    const target = leavingTo.current;
    leavingTo.current = null;
    if (target) {
      useAppStore.getState().setActiveModule(target.module, { force: true });
    } else {
      onClose();
    }
  }, [onClose]);

  const guard = useUnsavedChangesGuard({
    isDirty,
    onClose: leave,
    onDiscard: () => {
      forgetDrafts();
      setDraftsKey((key) => key + 1);
    },
  });
  const requestClose = guard.requestClose;

  // Going to another page with a draft half typed asks first, like Back.
  useEffect(() => {
    if (!isDirty) return;
    return useAppStore.getState().setLeaveGuard((next) => {
      leavingTo.current = { module: next };
      requestClose();
      return false;
    });
  }, [isDirty, requestClose]);

  const moveWithArrows = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    const back = event.key === "ArrowUp" || event.key === "ArrowLeft";
    if (!forward && !back) return;
    event.preventDefault();
    const next =
      (index + (forward ? 1 : -1) + SECTIONS.length) % SECTIONS.length;
    setTab(SECTIONS[next].id);
    tabRefs.current[next]?.focus();
  };

  const panel = (id: SettingsSectionId, children: ReactNode) => (
    <div
      role="tabpanel"
      id={`settings-panel-${id}`}
      aria-labelledby={`settings-tab-${id}`}
      hidden={tab !== id}
      className="space-y-8"
    >
      {children}
    </div>
  );

  return (
    <section
      aria-label="Settings"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
    >
      {/* A phone's app header names the page; the large-screen header shows
        the family name instead, so the page names itself there. */}
      <header className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2 sm:px-6">
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 gap-1.5 px-3"
          onClick={() => {
            leavingTo.current = null;
            requestClose();
          }}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </Button>
        {!isMobile && (
          <h2 className="text-lg leading-7 font-semibold text-foreground">
            Settings
          </h2>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 pb-10 sm:px-6">
          {/* Locking unmounts the sections, which takes away any dialog a parent
            had open from them and the drafts with it. */}
          <ParentLock
            isOpen
            prompt="Who is changing the settings?"
            onLock={forgetDrafts}
          >
            <div className="mt-4 flex flex-col gap-6 md:flex-row md:items-start">
              {/* Down the side on a tablet or the wall, where it stays put while
                a long section scrolls; across the top on a narrow phone. */}
              <div
                role="tablist"
                aria-label="Settings sections"
                aria-orientation="vertical"
                className="-mx-1 flex shrink-0 gap-1 overflow-x-auto px-1 pb-1 md:sticky md:top-4 md:mx-0 md:w-52 md:flex-col md:overflow-visible md:px-0"
              >
                {SECTIONS.map(({ id, label }, index) => (
                  <button
                    key={id}
                    ref={(element) => {
                      tabRefs.current[index] = element;
                    }}
                    id={`settings-tab-${id}`}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    aria-controls={`settings-panel-${id}`}
                    tabIndex={tab === id ? 0 : -1}
                    onClick={() => setTab(id)}
                    onKeyDown={(event) => moveWithArrows(event, index)}
                    className={cn(
                      "min-h-11 shrink-0 rounded-lg px-4 text-left text-sm font-medium transition-colors",
                      tab === id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="min-w-0 max-w-2xl flex-1">
                {panel(
                  "family",
                  <FamilyTab key={draftsKey} onDirtyChange={setFamilyDirty} />,
                )}
                {panel(
                  "home",
                  tab === "home" ? <HomeStripTilesSection /> : null,
                )}
                {panel("screen", <ScreenTab />)}
                {panel(
                  "notifications",
                  tab === "notifications" ? <NotificationsTab /> : null,
                )}
                {panel(
                  "weather",
                  // Its "Teams moved to Sports" link goes to that page itself.
                  <WeatherSportsTab
                    key={draftsKey}
                    onDirtyChange={setWeatherDirty}
                  />,
                )}
                {panel(
                  "photos",
                  <>
                    <PhotoStorageSection />
                    <PhotoSourceSection />
                  </>,
                )}
                {panel(
                  "accounts",
                  <>
                    <FamilyInboxSection />
                    {tab === "accounts" && <DevicesSection />}
                    <SignInPasswordSection
                      key={draftsKey}
                      onDirtyChange={setPasswordDirty}
                    />
                  </>,
                )}
                {panel("backup", <BackupTab onFamilyReset={onClose} />)}
              </div>
            </div>
          </ParentLock>
        </div>
      </div>
      {guard.dialog}
    </section>
  );
}
