import { HttpResponse, http } from "msw";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember, GameSession, GameSettings } from "@/lib/types";
import { useParentGraceStore } from "@/stores/parent-grace-store";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import type { HubGame, HubGameProps } from "./catalog";
import { GamePlayer } from "./game-player";

setupMswServer();

/**
 * Time's up (user, 2026-12-14): the game pauses and offers more time. A kid pays with
 * their own points and no PIN; a parent's PIN gives time free; a parent's own game
 * needs that parent's PIN. "I'm done", or nobody answering, goes back to Home.
 */

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

const SETTINGS: GameSettings = {
  enabled: true,
  pointsPerBlock: 1,
  blockMinutes: 3,
  allowedHoursEnabled: false,
  allowedFrom: null,
  allowedUntil: null,
  dailyCapEnabled: false,
  dailyCapMinutes: null,
  choresFirst: false,
  pinToStart: false,
  maxPointsPerSession: 15,
  addTimeEnabled: true,
};

function ranOut(memberId = "maya"): GameSession {
  const name = MEMBERS.find((m) => m.id === memberId)?.name ?? "Maya";
  return {
    id: "s1",
    memberId,
    memberName: name,
    minutes: 6,
    points: 2,
    game: null,
    startedAt: new Date(Date.now() - 6 * 60_000).toISOString(),
    endsAt: new Date(Date.now() - 1000).toISOString(),
  };
}

function StillHere(_: HubGameProps) {
  return <p>The game board</p>;
}

const GAME: HubGame = {
  id: "fruit-chop",
  name: "Fruit Chop",
  blurb: "Swipe to chop",
  emoji: "🍉",
  component: StillHere,
  scored: false,
  hasSound: false,
};

describe("GamePlayer when the time runs out", () => {
  let extended: Array<Record<string, unknown>>;
  let timeUps: number;

  beforeEach(() => {
    useParentGraceStore.setState({ grace: null });
    extended = [];
    timeUps = 0;
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    server.use(
      http.get(`${API_BASE}/games/settings`, () =>
        HttpResponse.json({ data: SETTINGS, message: "" }),
      ),
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({
          data: [
            { memberId: "mom", memberName: "Mom", role: "PARENT", points: 0 },
            { memberId: "maya", memberName: "Maya", role: "KID", points: 7 },
          ],
          message: "",
        }),
      ),
      http.get(`${API_BASE}/rewards`, () =>
        HttpResponse.json({ data: { rewards: [], waiting: [] }, message: "" }),
      ),
      http.post(`${API_BASE}/family/unlock`, async ({ request }) => {
        const body = (await request.json()) as { pin: string };
        return body.pin === "2468"
          ? HttpResponse.json({
              data: { pass: "pp_mom", expiresAt: "2099-01-01T00:00:00Z" },
              message: "Unlocked",
            })
          : HttpResponse.json(
              { message: "Wrong PIN for Mom." },
              { status: 403 },
            );
      }),
      http.post(
        `${API_BASE}/games/sessions/:id/extend`,
        async ({ request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          extended.push(body);
          const minutes = Number(body.minutes);
          return HttpResponse.json({
            data: {
              ...ranOut(),
              minutes: 6 + minutes,
              endsAt: new Date(Date.now() + minutes * 60_000).toISOString(),
            },
            message: "More time",
          });
        },
      ),
    );
  });

  function Harness({ start, waitMs }: { start: GameSession; waitMs?: number }) {
    const [session, setSession] = useState(start);
    return (
      <GamePlayer
        session={session}
        game={GAME}
        onChangeGame={() => undefined}
        onDone={() => undefined}
        onTimeUp={() => {
          timeUps += 1;
        }}
        onExtended={setSession}
        addTimeWaitMs={waitMs}
      />
    );
  }

  it("pauses the game and lets a kid add time with their own points, no PIN", async () => {
    const { user } = renderWithUser(<Harness start={ranOut()} />);
    const offer = await screen.findByRole("region", { name: "Time's up!" });
    // The game stays where it was, under the offer.
    expect(screen.getByText("The game board")).toBeInTheDocument();
    // Enabled once Maya's points have loaded.
    await waitFor(() =>
      expect(
        within(offer).getByRole("button", { name: "6 minutes, 2 points" }),
      ).toBeEnabled(),
    );
    // 15 points is more than Maya's 7.
    expect(
      within(offer).getByRole("button", { name: "45 minutes, 15 points" }),
    ).toBeDisabled();

    await user.click(
      within(offer).getByRole("button", { name: "15 minutes, 5 points" }),
    );

    await waitFor(() => expect(extended).toEqual([{ minutes: 15 }]));
    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "Time's up!" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("timer", { name: "Time left" })).toHaveTextContent(
      /^(15:00|14:5\d)$/,
    );
    expect(timeUps).toBe(0);
  });

  it("a parent's PIN gives a kid time without spending points", async () => {
    const { user } = renderWithUser(<Harness start={ranOut()} />);
    const offer = await screen.findByRole("region", { name: "Time's up!" });
    await user.click(
      within(offer).getByRole("button", { name: "A parent gives time" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "30 minutes, free" }),
    );
    // Any parent may give time: the pad first asks which one.
    await user.click(await screen.findByRole("button", { name: /Mom/ }));
    expect(await screen.findByLabelText(/Mom's PIN/)).toBeInTheDocument();
    await user.keyboard("2468");

    await waitFor(() =>
      expect(extended).toEqual([
        { minutes: 30, approverMemberId: "mom", pin: "pp_mom" },
      ]),
    );
  });

  it("a parent's gift asks for the PIN even right after that parent unlocked", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
      expiresAt: Date.now() + 300_000,
    });
    const { user } = renderWithUser(<Harness start={ranOut()} />);
    const offer = await screen.findByRole("region", { name: "Time's up!" });
    await user.click(
      within(offer).getByRole("button", { name: "A parent gives time" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "15 minutes, free" }),
    );
    // Any parent may give time: the pad first asks which one.
    await user.click(await screen.findByRole("button", { name: /Mom/ }));
    expect(await screen.findByLabelText(/Mom's PIN/)).toBeInTheDocument();
    expect(extended).toEqual([]);
  });

  it("a parent's own game needs that parent's PIN for more time", async () => {
    const { user } = renderWithUser(<Harness start={ranOut("mom")} />);
    const offer = await screen.findByRole("region", { name: "Time's up!" });
    expect(
      within(offer).queryByRole("button", { name: "A parent gives time" }),
    ).not.toBeInTheDocument();
    await user.click(
      within(offer).getByRole("button", { name: "60 minutes, free" }),
    );
    expect(await screen.findByLabelText(/Mom's PIN/)).toBeInTheDocument();
    await user.keyboard("2468");
    await waitFor(() =>
      expect(extended).toEqual([
        { minutes: 60, approverMemberId: "mom", pin: "pp_mom" },
      ]),
    );
  });

  it("says why when the server says no, and keeps the offer open", async () => {
    server.use(
      http.post(`${API_BASE}/games/sessions/:id/extend`, () =>
        HttpResponse.json(
          { message: "Maya has used today's game time.", code: "KID_LIMIT" },
          { status: 409 },
        ),
      ),
    );
    const { user } = renderWithUser(<Harness start={ranOut()} />);
    const offer = await screen.findByRole("region", { name: "Time's up!" });
    await user.click(
      within(offer).getByRole("button", { name: "6 minutes, 2 points" }),
    );
    expect(
      await screen.findByText("Maya has used today's game time."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Time's up!" }),
    ).toBeInTheDocument();
  });

  it("I'm done goes back to Home", async () => {
    const { user } = renderWithUser(<Harness start={ranOut()} />);
    const offer = await screen.findByRole("region", { name: "Time's up!" });
    await user.click(within(offer).getByRole("button", { name: "I'm done" }));
    expect(timeUps).toBe(1);
  });

  it("goes back to Home when nobody answers", async () => {
    renderWithUser(<Harness start={ranOut()} waitMs={200} />);
    await screen.findByRole("region", { name: "Time's up!" });
    await waitFor(() => expect(timeUps).toBe(1));
  });
});
