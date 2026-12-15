import { act } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChorePoints, FamilyMember, RewardShop } from "@/lib/types";
import { useParentGraceStore } from "@/stores";
import {
  API_BASE,
  seedMockFamily,
  seedMockRewardShop,
  server,
  setupMswServer,
} from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { APPROVALS_AUTO_LOCK_MS } from "./chore-approvals-sheet";
import { RewardsSheet } from "./rewards-sheet";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

const POINTS: ChorePoints[] = [
  { memberId: "mom", memberName: "Mom", role: "PARENT", points: 0 },
  { memberId: "maya", memberName: "Maya", role: "KID", points: 30 },
];

const SHOP: RewardShop = {
  rewards: [
    {
      id: "screen",
      title: "Screen time",
      description: "30 minutes",
      points: 20,
    },
    { id: "bike", title: "Bike ride", description: null, points: 50 },
  ],
  waiting: [],
};

function open() {
  return renderWithUser(<RewardsSheet isOpen onClose={() => {}} />);
}

async function tapPin(
  user: ReturnType<typeof renderWithUser>["user"],
  pin: string,
) {
  for (const digit of pin) {
    await user.click(screen.getByRole("button", { name: digit }));
  }
}

describe("RewardsSheet", () => {
  beforeEach(() => {
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    seedMockFamily({ id: "f", name: "F", members: MEMBERS, createdAt: "" });
    seedMockRewardShop(SHOP);
    server.use(
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({ data: POINTS, message: "" }),
      ),
    );
  });

  it("starts with who is choosing, kids first", async () => {
    open();
    const who = await screen.findByRole("group", { name: "Who is choosing?" });
    // Accessible names leave out the avatar's hidden initial.
    const [first, second] = within(who).getAllByRole("button", {
      name: /^(Maya|Mom)$/,
    });
    expect(first).toBe(within(who).getByRole("button", { name: "Maya" }));
    expect(second).toBe(within(who).getByRole("button", { name: "Mom" }));
  });

  it("shows what a kid's points buy and how many more the rest need", async () => {
    const { user } = open();
    await user.click(await screen.findByRole("button", { name: "Maya" }));

    expect(
      await screen.findByText("Maya has 30 points to spend"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ask for Screen time" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Ask for Bike ride" }),
    ).toBeDisabled();
    expect(screen.getByText("Needs 20 more points")).toBeInTheDocument();
  });

  it("asking holds the points until a parent decides, and can be taken back", async () => {
    const { user } = open();
    await user.click(await screen.findByRole("button", { name: "Maya" }));
    await user.click(
      await screen.findByRole("button", { name: "Ask for Screen time" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Confirm Screen time" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Asked for Screen time. A parent will decide.",
    );
    const waiting = await screen.findByRole("list", {
      name: "Waiting for a parent",
    });
    expect(waiting).toHaveTextContent("Screen time");
    expect(
      await screen.findByText("Maya has 10 points to spend (20 waiting)"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Take back Screen time" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("list", { name: "Waiting for a parent" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      await screen.findByText("Maya has 30 points to spend"),
    ).toBeInTheDocument();
  });

  it("parents add, change and remove rewards after their PIN", async () => {
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Manage rewards & points" }),
    );
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");

    expect(
      await screen.findByText("Changing rewards as Mom"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add a reward" }));
    await user.type(screen.getByLabelText("Reward"), "Ice cream");
    await user.clear(screen.getByLabelText("Points"));
    await user.type(screen.getByLabelText("Points"), "15");
    await user.click(screen.getByRole("button", { name: "Save reward" }));
    expect(await screen.findByText("Ice cream")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit Screen time" }));
    await user.clear(screen.getByLabelText("Points"));
    await user.type(screen.getByLabelText("Points"), "25");
    await user.click(screen.getByRole("button", { name: "Save reward" }));
    expect(await screen.findByText("25 points")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove Bike ride" }));
    await user.click(screen.getByRole("button", { name: "Remove reward" }));
    await waitFor(() =>
      expect(screen.queryByText("Bike ride")).not.toBeInTheDocument(),
    );
  });

  it("a wrong PIN keeps the rewards locked and says why", async () => {
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Manage rewards & points" }),
    );
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "1111");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Wrong PIN for Mom",
    );
    expect(
      screen.queryByText("Changing rewards as Mom"),
    ).not.toBeInTheDocument();
  });

  it("shows each person only the rewards offered to them, with their icons", async () => {
    seedMockRewardShop({
      rewards: [
        {
          id: "date",
          title: "Parent date",
          description: null,
          points: 10,
          icon: "🫶",
          memberIds: ["mom"],
        },
        {
          id: "ice",
          title: "Ice cream",
          description: null,
          points: 5,
          icon: "🍦",
          memberIds: ["maya"],
        },
        { id: "movie", title: "Movie night", description: null, points: 30 },
      ],
      waiting: [],
    });
    const { user } = open();
    await user.click(await screen.findByRole("button", { name: "Maya" }));

    const list = await screen.findByRole("list", { name: "Rewards" });
    expect(within(list).getByText("Ice cream")).toBeInTheDocument();
    expect(within(list).getByText("Movie night")).toBeInTheDocument();
    expect(within(list).queryByText("Parent date")).not.toBeInTheDocument();
    expect(within(list).getByText("🍦")).toBeInTheDocument();
  });

  it("a parent picks who a reward is for and its icon", async () => {
    let posted: Record<string, unknown> | null = null;
    server.use(
      http.post(`${API_BASE}/rewards`, async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(
          {
            data: {
              id: "new",
              title: posted.title,
              description: null,
              points: posted.points,
              icon: posted.icon,
              memberIds: posted.memberIds,
            },
            message: "",
          },
          { status: 201 },
        );
      }),
    );
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Manage rewards & points" }),
    );
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");
    await screen.findByText("Changing rewards as Mom");

    await user.click(screen.getByRole("button", { name: "Add a reward" }));
    await user.type(screen.getByLabelText("Reward"), "Ice cream");
    await user.type(screen.getByLabelText("Icon (optional)"), "🍦");
    const forWhom = screen.getByRole("group", { name: "Who it's for" });
    await user.click(within(forWhom).getByRole("button", { name: "Maya" }));
    await user.click(screen.getByRole("button", { name: "Save reward" }));

    await waitFor(() =>
      expect(posted).toMatchObject({
        title: "Ice cream",
        icon: "🍦",
        memberIds: ["maya"],
      }),
    );
  });

  it("a parent gives and takes away points by hand", async () => {
    const adjusted: Array<Record<string, unknown>> = [];
    server.use(
      http.post(`${API_BASE}/chores/points/adjust`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        adjusted.push(body);
        return HttpResponse.json({
          data: {
            memberId: "maya",
            memberName: "Maya",
            role: "KID",
            points: 30 + Number(body.points),
          },
          message: "",
        });
      }),
    );
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Manage rewards & points" }),
    );
    await user.click(screen.getByRole("button", { name: "Mom" }));
    await tapPin(user, "2468");
    await screen.findByText("Changing rewards as Mom");
    await user.click(screen.getByRole("tab", { name: "Points" }));

    const whose = screen.getByRole("group", { name: "Whose points" });
    await user.click(within(whose).getByRole("button", { name: "Maya" }));
    await user.type(screen.getByLabelText("How many points"), "39");
    await user.type(screen.getByLabelText("Why (optional)"), "From Skylight");
    await user.click(screen.getByRole("button", { name: "Give points" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Gave Maya 39 points. Maya has 69 now.",
    );
    await user.type(screen.getByLabelText("How many points"), "5");
    await user.click(screen.getByRole("button", { name: "Take away points" }));

    await waitFor(() => expect(adjusted).toHaveLength(2));
    expect(adjusted[0]).toEqual({
      approverMemberId: "mom",
      pin: "2468",
      memberId: "maya",
      points: 39,
      reason: "From Skylight",
    });
    expect(adjusted[1]).toMatchObject({ memberId: "maya", points: -5 });
  });

  it("a kid submits an ad-hoc point request for parent approval", async () => {
    const submitted: Array<Record<string, unknown>> = [];
    server.use(
      http.post(`${API_BASE}/chores/point-requests`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        submitted.push(body);
        return HttpResponse.json(
          {
            data: {
              id: "pr-1",
              memberId: body.memberId,
              memberName: "Maya",
              points: body.points,
              reason: body.reason,
              requestedAt: "2026-12-06T20:00:00Z",
            },
            message: "",
          },
          { status: 201 },
        );
      }),
    );

    const { user } = open();
    await user.click(await screen.findByRole("button", { name: "Maya" }));
    await user.click(
      await screen.findByRole("button", { name: "Ask for points" }),
    );
    await user.click(screen.getByRole("button", { name: "+5" }));
    await user.type(
      screen.getByLabelText("What did you do?"),
      "Unloaded the dishwasher",
    );
    await user.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Asked for 5 points (Unloaded the dishwasher). A parent will decide.",
    );
    expect(submitted).toEqual([
      {
        memberId: "maya",
        points: 5,
        reason: "Unloaded the dishwasher",
      },
    ]);
  });
});

function onMomsPhone(pin = "pp_phone") {
  act(() =>
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin,
      expiresAt: Date.now() + 300_000,
      fromPhone: true,
    }),
  );
}

describe("RewardsSheet on a parent's trusted phone", () => {
  it("manages without a PIN, with the pass in use by then, and doesn't lock when idle", async () => {
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    seedMockFamily({ id: "f", name: "F", members: MEMBERS, createdAt: "" });
    seedMockRewardShop(SHOP);
    const saved: Array<{ pin: string }> = [];
    server.use(
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({ data: POINTS, message: "" }),
      ),
      http.post(`${API_BASE}/rewards/manage`, () =>
        HttpResponse.json({ data: SHOP, message: "" }),
      ),
      http.post(`${API_BASE}/rewards`, async ({ request }) => {
        saved.push((await request.json()) as { pin: string });
        return HttpResponse.json({ data: SHOP.rewards[0], message: "" });
      }),
    );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onMomsPhone();
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Manage rewards & points" }),
    );
    await screen.findByText("Changing rewards as Mom");

    await user.click(screen.getByRole("button", { name: "Add a reward" }));
    await user.type(screen.getByLabelText("Reward"), "Ice cream");
    onMomsPhone("pp_renewed");
    await act(() => vi.advanceTimersByTimeAsync(APPROVALS_AUTO_LOCK_MS + 1000));
    // Locking and opening again would have lost what was typed.
    expect(screen.getByLabelText("Reward")).toHaveValue("Ice cream");
    await user.click(screen.getByRole("button", { name: "Save reward" }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].pin).toBe("pp_renewed");
  });
});
