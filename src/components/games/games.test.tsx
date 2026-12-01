import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, renderWithUser } from "@/test/test-utils";
import { BubblePopGame } from "./bubble-pop-game";
import { FourInARowGame } from "./four-in-a-row-game";
import { MemoryMatchGame } from "./memory-match-game";
import { MoleBopGame } from "./mole-bop-game";
import { SlideMergeGame } from "./slide-merge-game";

/** No shuffling: pairs sit side by side. */
const inOrder = () => 0.999;

describe("Memory Match", () => {
  it("finds pairs by touch and says so when all are found", async () => {
    const { user } = renderWithUser(
      <MemoryMatchGame faces={["🐶", "🐱"]} rng={inOrder} />,
    );
    const cards = screen.getAllByRole("button", { name: /^Card/ });
    expect(cards).toHaveLength(4);

    await user.click(cards[0]);
    await user.click(cards[1]);
    expect(cards[0]).toHaveAccessibleName("Card 1, 🐶, found");
    await user.click(cards[2]);
    await user.click(cards[3]);

    expect(
      await screen.findByText(/found them all in 2 turns/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Play again" }));
    expect(screen.getAllByRole("button", { name: /face down/ })).toHaveLength(
      4,
    );
  });
});

describe("Slide & Merge", () => {
  it("moves with the arrow buttons, the keyboard and a swipe", async () => {
    const { user } = renderWithUser(<SlideMergeGame rng={() => 0} />);
    const board = screen.getByRole("group", { name: "Slide & Merge board" });
    const tiles = () =>
      within(board)
        .getAllByTestId("slide-tile")
        .map((cell) => cell.textContent);
    expect(tiles().filter(Boolean)).toHaveLength(2);

    const before = tiles().join(",");
    await user.click(screen.getByRole("button", { name: "Slide right" }));
    expect(tiles().join(",")).not.toBe(before);

    const afterButton = tiles().join(",");
    fireEvent.keyDown(window, { key: "ArrowDown" });
    expect(tiles().join(",")).not.toBe(afterButton);

    const afterKey = tiles().join(",");
    fireEvent.pointerDown(board, { clientX: 200, clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(board, { clientX: 50, clientY: 205, pointerId: 1 });
    expect(tiles().join(",")).not.toBe(afterKey);
  });
});

describe("Four in a Row", () => {
  it("two players take turns and the first four in a line wins", async () => {
    const { user } = renderWithUser(<FourInARowGame rng={() => 0} />);
    await user.click(screen.getByRole("button", { name: "Two players" }));
    for (const column of [1, 1, 2, 2, 3, 3, 4]) {
      await user.click(
        screen.getByRole("button", { name: `Drop in column ${column}` }),
      );
    }
    expect(await screen.findByText("Red wins!")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Drop in column 5" }),
    ).toBeDisabled();
  });

  it("the hub answers your move", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { user } = renderWithUser(<FourInARowGame rng={() => 0} />);
    await user.click(screen.getByRole("button", { name: "Play the hub" }));
    await user.click(screen.getByRole("button", { name: "Drop in column 4" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getAllByLabelText(/yellow disc/i)).toHaveLength(1);
    expect(screen.getByText("Your turn")).toBeInTheDocument();
  });

  afterEach(() => vi.useRealTimers());
});

describe("Bubble Pop", () => {
  afterEach(() => vi.useRealTimers());

  it("bubbles rise for thirty seconds and tapping one scores", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<BubblePopGame rng={() => 0.5} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    const bubble = screen.getAllByRole("button", { name: "Bubble" })[0];
    fireEvent.pointerDown(bubble);
    expect(screen.getByText(/Score: [1-9]/)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByText(/Time's up/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
  });
});

describe("scores", () => {
  afterEach(() => vi.useRealTimers());

  it("Bubble Pop reports its score when the thirty seconds are up", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onScore = vi.fn();
    render(<BubblePopGame rng={() => 0.5} onScore={onScore} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    fireEvent.pointerDown(screen.getAllByRole("button", { name: "Bubble" })[0]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(onScore).toHaveBeenCalledTimes(1);
    expect(onScore.mock.calls[0][0]).toBeGreaterThan(0);
  });

  it("Slide & Merge reports the score so far when the game is closed", async () => {
    const onScore = vi.fn();
    const { user, unmount } = renderWithUser(
      <SlideMergeGame rng={() => 0} onScore={onScore} />,
    );
    for (let i = 0; i < 6; i++) {
      await user.click(screen.getByRole("button", { name: "Slide left" }));
      await user.click(screen.getByRole("button", { name: "Slide down" }));
    }
    const shown = Number(
      screen.getByText(/^Score: \d+$/).textContent?.replace("Score: ", ""),
    );
    expect(shown).toBeGreaterThan(0);
    unmount();
    expect(onScore).toHaveBeenCalledWith(shown);
  });
});

describe("Mole Bop", () => {
  afterEach(() => vi.useRealTimers());

  it("moles pop up for thirty seconds; a tap bops one and the score is reported", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onScore = vi.fn();
    render(<MoleBopGame rng={() => 0.5} onScore={onScore} />);
    expect(screen.getAllByRole("button", { name: /^Hole/ })).toHaveLength(9);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    const mole = screen.getByRole("button", {
      name: /^Hole \d, (golden )?mole$/,
    });
    fireEvent.pointerDown(mole);
    expect(screen.getByText(/^Score: [13]$/)).toBeInTheDocument();
    expect(mole).toHaveAccessibleName(/^Hole \d$/);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByText(/Time's up! Score [13]/)).toBeInTheDocument();
    expect(onScore).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
  });

  it("number keys bop the holes too, 1 at the top left", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<MoleBopGame rng={() => 0} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    // rng 0 always picks the first free hole.
    expect(
      screen.getByRole("button", { name: /^Hole 1, (golden )?mole$/ }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "1" });
    expect(screen.getByText(/^Score: [13]$/)).toBeInTheDocument();
  });
});
