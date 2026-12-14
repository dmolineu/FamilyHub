import { Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
  useAddLearnSite,
  useDeleteLearnSite,
  useFamilyMembers,
  useLearnSettings,
  useLearnSites,
  useUpdateLearnSettings,
  useUpdateLearnSite,
} from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MemberMultiSelect } from "@/components/ui/member-multi-select";
import { missingStarterSites } from "@/lib/learn-sites";
import type { LearnSettings, LearnSite, LearnSiteInput } from "@/lib/types";
import { FlashcardsManage } from "./flashcards-manage";

const HEADING =
  "text-sm font-semibold uppercase tracking-wider text-muted-foreground";

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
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

const numberOf = (value: string) => Number(value.replace(/\D/g, "")) || 0;

/**
 * Learn's settings: on or off, free or at Learn's own points rate (apart from the games
 * price; user, 2026-12-13), and the kids' daily limit, for the family and per kid
 * (30 minutes unless changed; user, 2026-12-07). A kid's box left empty uses the
 * family's limit. Saved as the parent who unlocked Manage Learn.
 */
function LearnSettingsForm() {
  const query = useLearnSettings();
  const update = useUpdateLearnSettings();
  const members = useFamilyMembers();
  const kids = members.filter((member) => member.role === "KID");
  const [draft, setDraft] = useState<LearnSettings | null>(null);
  // Each kid's own limit as typed; "" means the family's limit.
  const [kidMinutes, setKidMinutes] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data && draft === null) {
      setDraft(query.data);
      setKidMinutes(
        Object.fromEntries(
          query.data.memberLimits.map((limit) => [
            limit.memberId,
            String(limit.dailyMinutes),
          ]),
        ),
      );
    }
  }, [query.data, draft]);

  if (!draft) return null;

  const set = <K extends keyof LearnSettings>(
    key: K,
    value: LearnSettings[K],
  ) => {
    setStatus(null);
    setDraft({ ...draft, [key]: value });
  };

  const save = async () => {
    setError(null);
    setStatus(null);
    const memberLimits = kids
      .filter((kid) => numberOf(kidMinutes[kid.id] ?? "") > 0)
      .map((kid) => ({
        memberId: kid.id,
        dailyMinutes: numberOf(kidMinutes[kid.id] ?? ""),
      }));
    try {
      const saved = await update.mutateAsync({
        enabled: draft.enabled,
        costsPoints: draft.costsPoints,
        pointsPerBlock: draft.pointsPerBlock,
        blockMinutes: draft.blockMinutes,
        dailyCapEnabled: draft.dailyCapEnabled,
        dailyCapMinutes: draft.dailyCapMinutes,
        memberLimits,
      });
      setDraft(saved.data);
      setStatus("Saved.");
    } catch (e) {
      setError(messageOf(e, "That didn't save."));
    }
  };

  return (
    <section className="space-y-4">
      <h3 className={HEADING}>Settings</h3>
      <Toggle
        label="Learn is on"
        checked={draft.enabled}
        onChange={(v) => set("enabled", v)}
      />
      <Toggle
        label="Learn costs points"
        checked={draft.costsPoints}
        onChange={(v) => set("costsPoints", v)}
      />
      {draft.costsPoints ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="learn-points">Learn points</Label>
            <Input
              id="learn-points"
              inputMode="numeric"
              value={String(draft.pointsPerBlock)}
              onChange={(e) => set("pointsPerBlock", numberOf(e.target.value))}
              className="h-11 w-20 bg-input text-center"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="learn-block">per Learn minutes</Label>
            <Input
              id="learn-block"
              inputMode="numeric"
              value={String(draft.blockMinutes)}
              onChange={(e) => set("blockMinutes", numberOf(e.target.value))}
              className="h-11 w-20 bg-input text-center"
            />
          </div>
          <p className="pb-3 text-sm text-muted-foreground">
            Its own rate, separate from games. Parents never pay.
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Learn is free. Switch this on to charge points at Learn's own rate.
        </p>
      )}

      <Toggle
        label="Daily limit for kids"
        checked={draft.dailyCapEnabled}
        onChange={(v) => set("dailyCapEnabled", v)}
      />
      {draft.dailyCapEnabled && (
        <>
          <div className="space-y-1">
            <Label htmlFor="learn-cap">Minutes a day</Label>
            <Input
              id="learn-cap"
              inputMode="numeric"
              value={String(draft.dailyCapMinutes)}
              onChange={(e) => set("dailyCapMinutes", numberOf(e.target.value))}
              className="h-11 w-20 bg-input text-center"
            />
            <p className="text-xs text-muted-foreground">
              Counted apart from game time.
            </p>
          </div>
          {kids.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                A kid's own limit (empty uses {draft.dailyCapMinutes}):
              </p>
              <div className="flex flex-wrap gap-3">
                {kids.map((kid) => (
                  <div key={kid.id} className="space-y-1">
                    <Label htmlFor={`learn-cap-${kid.id}`}>
                      {kid.name}'s minutes a day
                    </Label>
                    <Input
                      id={`learn-cap-${kid.id}`}
                      inputMode="numeric"
                      placeholder={String(draft.dailyCapMinutes)}
                      value={kidMinutes[kid.id] ?? ""}
                      onChange={(e) => {
                        setStatus(null);
                        setKidMinutes({
                          ...kidMinutes,
                          [kid.id]: e.target.value.replace(/\D/g, ""),
                        });
                      }}
                      className="h-11 w-24 bg-input text-center"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="flex items-center gap-3">
        <Button
          type="button"
          className="h-11"
          onClick={save}
          disabled={update.isPending}
        >
          Save Learn settings
        </Button>
        {status && <p className="text-sm text-muted-foreground">{status}</p>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

/** Adding or editing one site; the address must start with http(s), the server checks. */
function SiteForm({
  site,
  onDone,
}: {
  site: LearnSite | null;
  onDone: () => void;
}) {
  const members = useFamilyMembers();
  const add = useAddLearnSite();
  const update = useUpdateLearnSite();
  const [title, setTitle] = useState(site?.title ?? "");
  const [url, setUrl] = useState(site?.url ?? "");
  const [category, setCategory] = useState(site?.category ?? "");
  const [icon, setIcon] = useState(site?.icon ?? "");
  const [memberIds, setMemberIds] = useState<string[]>(site?.memberIds ?? []);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const input: LearnSiteInput = {
      title: title.trim(),
      url: url.trim(),
      category: category.trim() || null,
      icon: icon.trim() || null,
      enabled: site?.enabled ?? true,
      memberIds,
    };
    try {
      if (site) await update.mutateAsync({ id: site.id, site: input });
      else await add.mutateAsync(input);
      onDone();
    } catch (e) {
      setError(messageOf(e, "That didn't save."));
    }
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-xl border bg-muted/40 p-3"
    >
      <div className="space-y-1">
        <Label htmlFor="learn-site-title">Name</Label>
        <Input
          id="learn-site-title"
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
          className="h-11 bg-input"
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="learn-site-url">Address</Label>
        <Input
          id="learn-site-url"
          // Not type="url": the browser's own check would hide the server's message.
          inputMode="url"
          autoCapitalize="none"
          placeholder="https://"
          value={url}
          maxLength={500}
          onChange={(e) => setUrl(e.target.value)}
          className="h-11 bg-input"
        />
      </div>
      <div className="flex gap-3">
        <div className="flex-1 space-y-1">
          <Label htmlFor="learn-site-category">Category</Label>
          <Input
            id="learn-site-category"
            value={category}
            maxLength={30}
            onChange={(e) => setCategory(e.target.value)}
            className="h-11 bg-input"
          />
        </div>
        <div className="w-24 space-y-1">
          <Label htmlFor="learn-site-icon">Icon</Label>
          <Input
            id="learn-site-icon"
            value={icon}
            maxLength={16}
            onChange={(e) => setIcon(e.target.value)}
            className="h-11 bg-input text-center"
          />
        </div>
      </div>
      <fieldset className="m-0 space-y-1 border-0 p-0">
        <legend className="text-sm font-medium">Who sees it</legend>
        <MemberMultiSelect
          members={members}
          value={memberIds}
          onChange={setMemberIds}
          anyoneLabel="Everyone"
        />
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="submit"
          className="h-11"
          disabled={add.isPending || update.isPending}
        >
          {site ? "Save site" : "Add site"}
        </Button>
        <Button type="button" variant="ghost" className="h-11" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** One site in the parents' list: show or hide it, edit it, or remove it (two taps). */
function SiteRow({ site, onEdit }: { site: LearnSite; onEdit: () => void }) {
  const update = useUpdateLearnSite();
  const remove = useDeleteLearnSite();
  const members = useFamilyMembers();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who =
    site.memberIds.length === 0
      ? "Everyone"
      : members
          .filter((member) => site.memberIds.includes(member.id))
          .map((member) => member.name)
          .join(", ");

  const toggle = async (enabled: boolean) => {
    setError(null);
    try {
      await update.mutateAsync({
        id: site.id,
        site: {
          title: site.title,
          url: site.url,
          category: site.category,
          icon: site.icon,
          enabled,
          memberIds: site.memberIds,
        },
      });
    } catch (e) {
      setError(messageOf(e, "That didn't save."));
    }
  };

  const removeSite = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setError(null);
    try {
      await remove.mutateAsync(site.id);
    } catch (e) {
      setConfirming(false);
      setError(messageOf(e, "That wasn't removed."));
    }
  };

  return (
    <li className="space-y-1 rounded-xl border p-3">
      <div className="flex items-center gap-3">
        <input
          type="checkbox"
          aria-label={`Show ${site.title}`}
          checked={site.enabled}
          onChange={(e) => toggle(e.target.checked)}
          className="h-5 w-5 shrink-0 accent-primary"
        />
        <span className="text-2xl" aria-hidden="true">
          {site.icon ?? "🌐"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{site.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {site.category ?? "More"} · {who}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          aria-label={`Edit ${site.title}`}
          onClick={onEdit}
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant={confirming ? "destructive" : "ghost"}
          size={confirming ? "default" : "icon"}
          className={confirming ? "h-11" : "h-11 w-11"}
          aria-label={
            confirming
              ? `Tap again to remove ${site.title}`
              : `Remove ${site.title}`
          }
          onClick={removeSite}
        >
          {confirming ? (
            "Tap again"
          ) : (
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

/** The parents' list: suggested sites in one tap, then add, edit, hide or remove. */
function LearnSitesEditor() {
  const sitesQuery = useLearnSites();
  const add = useAddLearnSite();
  const sites = sitesQuery.data ?? [];
  // null: no form; "new": adding; a site id: editing that site.
  const [editing, setEditing] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const addSuggested = async () => {
    setStatus(null);
    setError(null);
    const missing = missingStarterSites(sites);
    if (missing.length === 0) {
      setStatus("All suggested sites are already on the list.");
      return;
    }
    setAdding(true);
    let added = 0;
    try {
      // One at a time, so the list keeps the starter order.
      for (const starter of missing) {
        await add.mutateAsync({ ...starter, memberIds: [] });
        added += 1;
      }
      setStatus(`Added ${added} sites.`);
    } catch (e) {
      setError(
        `Added ${added} sites, then: ${messageOf(e, "a site didn't save.")}`,
      );
    } finally {
      setAdding(false);
    }
  };

  const editingSite = sites.find((site) => site.id === editing) ?? null;

  return (
    <section className="space-y-3">
      <h3 className={HEADING}>Sites</h3>
      <p className="text-sm text-muted-foreground">
        Kids see only the sites here. A new site shows to everyone until you
        pick who sees it.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={addSuggested}
          disabled={adding}
        >
          Add suggested sites
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={() => setEditing("new")}
        >
          Add a site
        </Button>
      </div>
      {status && <p className="text-sm text-muted-foreground">{status}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {editing !== null && (
        <SiteForm
          key={editing}
          site={editingSite}
          onDone={() => setEditing(null)}
        />
      )}
      <ul className="space-y-2">
        {sites.map((site) => (
          <SiteRow
            key={site.id}
            site={site}
            onEdit={() => setEditing(site.id)}
          />
        ))}
      </ul>
    </section>
  );
}

/** Everything a parent changes about Learn, shown behind the parent lock. */
export function LearnManage() {
  return (
    <div className="space-y-8 py-4">
      <LearnSettingsForm />
      <LearnSitesEditor />
      <FlashcardsManage />
    </div>
  );
}
