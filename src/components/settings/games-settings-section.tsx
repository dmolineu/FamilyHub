import { useEffect, useState } from "react";
import { useGameSettings, useUpdateGameSettings } from "@/api";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { useParentSession } from "@/components/chores/parent-session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { GameSettings } from "@/lib/types";

/**
 * Games: on or off, the price of play time, and the limits for kids, each switched on
 * and set here (parents are never limited). Saved as the parent who unlocked
 * Settings; if nobody had to (no parent PIN yet), Save asks for one.
 */
export function GamesSettingsSection() {
  const query = useGameSettings();
  const update = useUpdateGameSettings();
  const session = useParentSession();
  const [draft, setDraft] = useState<GameSettings | null>(null);
  const [askPin, setAskPin] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data && draft === null) setDraft(query.data);
  }, [query.data, draft]);

  if (!draft) return null;

  const set = <K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K],
  ) => {
    setStatus(null);
    setDraft({ ...draft, [key]: value });
  };
  const numberOf = (value: string) => Number(value.replace(/\D/g, "")) || 0;

  const save = async (approverMemberId: string, pin: string) => {
    setError(null);
    try {
      const saved = await update.mutateAsync({
        approverMemberId,
        pin,
        ...draft,
      });
      setDraft(saved.data);
      setStatus("Saved.");
      setAskPin(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save.");
      throw e;
    }
  };

  return (
    <section className="space-y-4">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
        Games
      </h3>
      <Toggle
        label="Games are on"
        checked={draft.enabled}
        onChange={(v) => set("enabled", v)}
      />

      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="games-points">Points</Label>
          <Input
            id="games-points"
            inputMode="numeric"
            value={String(draft.pointsPerBlock)}
            onChange={(e) => set("pointsPerBlock", numberOf(e.target.value))}
            className="h-11 w-20 bg-input text-center"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="games-block">per minutes</Label>
          <Input
            id="games-block"
            inputMode="numeric"
            value={String(draft.blockMinutes)}
            onChange={(e) => set("blockMinutes", numberOf(e.target.value))}
            className="h-11 w-20 bg-input text-center"
          />
        </div>
        <p className="pb-3 text-sm text-muted-foreground">
          30 minutes costs{" "}
          {draft.blockMinutes > 0
            ? Math.ceil(30 / draft.blockMinutes) * draft.pointsPerBlock
            : "?"}{" "}
          points.
        </p>
      </div>

      <div className="space-y-1">
        <Label htmlFor="games-max">Most points a session</Label>
        <Input
          id="games-max"
          inputMode="numeric"
          value={String(draft.maxPointsPerSession ?? 15)}
          onChange={(e) => set("maxPointsPerSession", numberOf(e.target.value))}
          className="h-11 w-20 bg-input text-center"
        />
        <p className="text-xs text-muted-foreground">
          Kids choose 2, 5, 10 or 15 points of play, up to this.
        </p>
      </div>

      <p className="text-sm text-muted-foreground">
        Limits for kids (parents can always play):
      </p>
      <Toggle
        label="Allowed hours"
        checked={draft.allowedHoursEnabled}
        onChange={(v) => set("allowedHoursEnabled", v)}
      />
      {draft.allowedHoursEnabled && (
        <div className="flex gap-3 pl-8">
          <div className="space-y-1">
            <Label htmlFor="games-from">From</Label>
            <Input
              id="games-from"
              type="time"
              value={draft.allowedFrom ?? ""}
              onChange={(e) => set("allowedFrom", e.target.value || null)}
              className="h-11 w-36 bg-input"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="games-until">Until</Label>
            <Input
              id="games-until"
              type="time"
              value={draft.allowedUntil ?? ""}
              onChange={(e) => set("allowedUntil", e.target.value || null)}
              className="h-11 w-36 bg-input"
            />
          </div>
        </div>
      )}
      <Toggle
        label="Daily limit per kid"
        checked={draft.dailyCapEnabled}
        onChange={(v) => {
          setStatus(null);
          setDraft({
            ...draft,
            dailyCapEnabled: v,
            dailyCapMinutes: draft.dailyCapMinutes ?? 60,
          });
        }}
      />
      {draft.dailyCapEnabled && (
        <div className="space-y-1 pl-8">
          <Label htmlFor="games-cap">Minutes a day</Label>
          <Input
            id="games-cap"
            inputMode="numeric"
            value={
              draft.dailyCapMinutes === null
                ? ""
                : String(draft.dailyCapMinutes)
            }
            onChange={(e) =>
              set(
                "dailyCapMinutes",
                e.target.value ? numberOf(e.target.value) : null,
              )
            }
            className="h-11 w-24 bg-input text-center"
          />
        </div>
      )}
      <Toggle
        label="Chores first (today's own chores ticked off)"
        checked={draft.choresFirst}
        onChange={(v) => set("choresFirst", v)}
      />
      <Toggle
        label="A parent's PIN to start"
        checked={draft.pinToStart}
        onChange={(v) => set("pinToStart", v)}
      />
      {/* User, 2026-12-14: off, a game ends at its time and goes back to Home. */}
      <Toggle
        label="Add time when it runs out"
        checked={draft.addTimeEnabled !== false}
        onChange={(v) => set("addTimeEnabled", v)}
      />

      {askPin ? (
        <ParentPinPad
          prompt="Who is changing games?"
          submitLabel="Save"
          onSubmit={save}
        />
      ) : (
        <Button
          className="min-h-11"
          disabled={update.isPending}
          onClick={() =>
            session
              ? save(session.approverMemberId, session.pin).catch(
                  () => undefined,
                )
              : setAskPin(true)
          }
        >
          Save games settings
        </Button>
      )}
      {status && (
        <p role="status" className="text-sm text-foreground">
          {status}
        </p>
      )}
      {error && !askPin && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-foreground">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 accent-primary"
      />
      {label}
    </label>
  );
}
