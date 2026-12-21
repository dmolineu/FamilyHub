import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { haptics } from "@/lib/haptics";
import type { ChoreBoardItem } from "@/lib/types";
import { ChoreRow } from "./chore-row";

// Cast: the row only reads templateId/title/cadence/completed.
const baseChore = {
  templateId: "t1",
  title: "Dishes",
  cadence: "DAILY",
  completed: false,
} as ChoreBoardItem;

describe("ChoreRow haptics", () => {
  it("fires success() on the complete path", async () => {
    const success = vi.spyOn(haptics, "success").mockImplementation(() => {});
    render(
      <ChoreRow
        chore={baseChore}
        onComplete={vi.fn()}
        onUncomplete={vi.fn()}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /mark dishes complete/i }),
    );
    expect(success).toHaveBeenCalledTimes(1);
  });

  it("does NOT fire success() on the uncomplete path", async () => {
    const success = vi.spyOn(haptics, "success").mockImplementation(() => {});
    render(
      <ChoreRow
        chore={{ ...baseChore, completed: true }}
        onComplete={vi.fn()}
        onUncomplete={vi.fn()}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: /mark dishes incomplete/i }),
    );
    expect(success).not.toHaveBeenCalled();
  });
});

it("sizes the checkoff at 44px unconditionally, not only at lg", () => {
  render(<ChoreRow chore={baseChore} onComplete={() => {}} />);
  const checkoff = screen.getByTestId("chore-checkoff");
  expect(checkoff.className).toContain("h-11");
  expect(checkoff.className).toContain("w-11");
  expect(checkoff.className).not.toContain("lg:h-11");
  // The tappable control is the button wrapping it, not the indicator itself.
  expect(screen.getByRole("button", { name: /^Mark / }).className).toContain(
    "min-h-11",
  );
});

it("exposes exactly one completion control, labelled for the current state", () => {
  const { rerender } = render(
    <ChoreRow chore={baseChore} onComplete={() => {}} />,
  );
  expect(screen.getAllByRole("button", { name: /^Mark / })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /^Complete / })).toBeNull();

  // A static label would still read "Complete Dishes" here while activating it
  // un-completes the chore.
  rerender(
    <ChoreRow
      chore={{ ...baseChore, completed: true }}
      onUncomplete={() => {}}
    />,
  );
  expect(
    screen.getByRole("button", { name: "Mark Dishes incomplete" }),
  ).toBeInTheDocument();
});

it("lets the row body complete the chore", async () => {
  const onComplete = vi.fn();
  render(<ChoreRow chore={baseChore} onComplete={onComplete} />);
  // The title text sits inside the toggle, so tapping it completes the chore.
  await userEvent.click(screen.getByTestId("chore-title"));
  expect(onComplete).toHaveBeenCalledTimes(1);
});

it("keeps Archive separate from the row-body target", async () => {
  const onComplete = vi.fn();
  const onArchive = vi.fn();
  render(
    <ChoreRow
      chore={baseChore}
      onComplete={onComplete}
      onArchive={onArchive}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: /^Archive / }));
  expect(onArchive).toHaveBeenCalledTimes(1);
  expect(onComplete).not.toHaveBeenCalled();
});

describe("ChoreRow cadence label", () => {
  it("hides the cadence label when the active scope already implies it", () => {
    render(
      <ChoreRow chore={baseChore} activeScope="TODAY" onComplete={() => {}} />,
    );
    expect(screen.queryByText("Daily")).toBeNull();
  });

  it("shows the cadence label when the scope does not imply it", () => {
    render(
      <ChoreRow
        chore={baseChore}
        activeScope="THIS_WEEK"
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("Daily")).toBeInTheDocument();
  });

  it("shows the cadence label when no scope is supplied", () => {
    render(<ChoreRow chore={baseChore} onComplete={() => {}} />);
    expect(screen.getByText("Daily")).toBeInTheDocument();
  });
});

describe("ChoreRow for a chore anyone can do", () => {
  const members = [
    { id: "member-1", name: "Leo", color: "coral" as const },
    { id: "member-2", name: "Maya", color: "teal" as const },
  ];
  const anyoneChore = {
    ...baseChore,
    title: "Feed the dog",
    assignedToMemberId: null,
  } as ChoreBoardItem;

  it("asks who did it before completing, then reports that member", async () => {
    const success = vi.spyOn(haptics, "success").mockImplementation(() => {});
    const onComplete = vi.fn();
    render(
      <ChoreRow
        chore={anyoneChore}
        members={members}
        onComplete={onComplete}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: /mark feed the dog complete/i }),
    );
    expect(onComplete).not.toHaveBeenCalled();

    const chooser = screen.getByRole("group", {
      name: /who completed feed the dog/i,
    });
    await userEvent.click(
      within(chooser).getByRole("button", { name: "Maya" }),
    );

    expect(onComplete).toHaveBeenCalledWith("member-2");
    expect(success).toHaveBeenCalledTimes(1);
  });

  it("says who did it once completed", () => {
    render(
      <ChoreRow
        chore={{
          ...anyoneChore,
          completed: true,
          completedByMemberId: "member-2",
        }}
        members={members}
        completedByName="Maya"
      />,
    );

    expect(screen.getByText("Done by Maya")).toBeInTheDocument();
  });
});

it("labels a weekly chore pinned to days with those days instead of Weekly", () => {
  render(
    <ChoreRow
      chore={{
        ...baseChore,
        cadence: "WEEKLY",
        daysOfWeek: ["MONDAY", "THURSDAY"],
      }}
      activeScope="TODAY"
      onComplete={() => {}}
    />,
  );

  expect(screen.getByText("Mon · Thu")).toBeInTheDocument();
  expect(screen.queryByText("Weekly")).not.toBeInTheDocument();
});

describe("ChoreRow approvals", () => {
  it("marks a kid's ticked chore as waiting for a parent", () => {
    render(
      <ChoreRow
        chore={{ ...baseChore, completed: true, status: "PENDING", points: 5 }}
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("Waiting for a parent")).toBeInTheDocument();
  });

  it("shows what the chore is worth", () => {
    render(
      <ChoreRow chore={{ ...baseChore, points: 5 }} onComplete={() => {}} />,
    );
    expect(screen.getByText("5 pts")).toBeInTheDocument();
  });

  it("shows nothing about points for a chore without any", () => {
    render(<ChoreRow chore={baseChore} onComplete={() => {}} />);
    expect(screen.queryByText(/pts/)).not.toBeInTheDocument();
  });
});

describe("ChoreRow icons, times and after-done chores", () => {
  it("shows the chore's icon before its title", () => {
    render(
      <ChoreRow chore={{ ...baseChore, icon: "🧺" }} onComplete={() => {}} />,
    );
    expect(screen.getByTestId("chore-icon")).toHaveTextContent("🧺");
  });

  it("shows when in the day it is meant to be done", () => {
    render(
      <ChoreRow
        chore={{ ...baseChore, timeOfDay: "20:00" }}
        activeScope="TODAY"
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("8:00 PM")).toBeInTheDocument();
  });

  it("says how long an after-done chore rests, even among today's chores", () => {
    render(
      <ChoreRow
        chore={{ ...baseChore, cadence: "AFTER_DONE", repeatEveryDays: 2 }}
        activeScope="TODAY"
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("Every 2 days after done")).toBeInTheDocument();
  });

  it("says every day for a one-day gap", () => {
    render(
      <ChoreRow
        chore={{ ...baseChore, cadence: "AFTER_DONE", repeatEveryDays: 1 }}
        activeScope="TODAY"
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("The day after done")).toBeInTheDocument();
  });

  it("says every other day for a fixed two-day schedule", () => {
    render(
      <ChoreRow
        chore={{ ...baseChore, cadence: "EVERY_N_DAYS", repeatEveryDays: 2 }}
        activeScope="TODAY"
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("Every other day")).toBeInTheDocument();
  });

  it("says every N days for a longer fixed schedule", () => {
    render(
      <ChoreRow
        chore={{ ...baseChore, cadence: "EVERY_N_DAYS", repeatEveryDays: 3 }}
        activeScope="TODAY"
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("Every 3 days")).toBeInTheDocument();
  });

  it("marks a one-time chore", () => {
    render(
      <ChoreRow
        chore={{ ...baseChore, cadence: "ONCE" }}
        activeScope="TODAY"
        onComplete={() => {}}
      />,
    );
    expect(screen.getByText("One time")).toBeInTheDocument();
  });
});
