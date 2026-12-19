import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, renderWithUser } from "@/test/test-utils";
import { AirHockeyGame } from "./air-hockey-game";
import { BrickBreakerGame } from "./brick-breaker-game";
import { BubblePopGame } from "./bubble-pop-game";
import { CastleKeepGame } from "./castle-keep-game";
import { FourInARowGame } from "./four-in-a-row-game";
import { FruitChopGame } from "./fruit-chop-game";
import type { Puzzle } from "./logic/pupduku";
import { MemoryMatchGame } from "./memory-match-game";
import { MoleBopGame } from "./mole-bop-game";
import { PancakeRushGame } from "./pancake-rush-game";
import { PupdukuGame } from "./pupduku-game";
import { RainbowBridgeGame } from "./rainbow-bridge-game";
import { SlideMergeGame } from "./slide-merge-game";
import { TagTeamDashGame } from "./tag-team-dash-game";
import { TreasureDropGame } from "./treasure-drop-game";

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

/**
 * jsdom has no canvas drawing and no layout: drawing is skipped (no context) and the
 * play area is 1600 x 900 px, so a 160 x 90 world is 10 px to a unit.
 */
function fakeCanvasLayout() {
  // The setup's ResizeObserver mock can't be called with `new`; the playfield does.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getBoundingClientRect",
  ).mockReturnValue({
    left: 0,
    top: 0,
    right: 1600,
    bottom: 900,
    width: 1600,
    height: 900,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
}

/**
 * A pointer event with a position and a pointer id. jsdom has no PointerEvent, so
 * fireEvent's would lose both; a MouseEvent carrying a pointerId reaches React the same.
 */
function pointer(
  type: "pointerdown" | "pointermove" | "pointerup",
  target: Element,
  { pointerId, x, y }: { pointerId: number; x: number; y: number },
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, "pointerId", { value: pointerId });
  act(() => {
    target.dispatchEvent(event);
  });
}

describe("Fruit Chop", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("a swipe through thrown fruit chops it; the round lasts a minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onScore = vi.fn();
    render(<FruitChopGame rng={() => 0.5} onScore={onScore} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    // rng 0.5 throws one fruit straight up the middle (x = 80 units = 800 px).
    const board = screen.getByLabelText("Fruit Chop play area");
    pointer("pointerdown", board, { pointerId: 1, x: 800, y: 5 });
    pointer("pointermove", board, { pointerId: 1, x: 800, y: 895 });
    pointer("pointerup", board, { pointerId: 1, x: 800, y: 895 });
    expect(screen.getByText("Score: 1")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText(/Time's up! Score \d+/)).toBeInTheDocument();
    expect(onScore).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
  });

  it("each finger cuts along its own path", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<FruitChopGame rng={() => 0.5} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    const board = screen.getByLabelText("Fruit Chop play area");
    pointer("pointerdown", board, { pointerId: 1, x: 100, y: 450 });
    pointer("pointerdown", board, { pointerId: 2, x: 800, y: 5 });
    pointer("pointermove", board, { pointerId: 1, x: 300, y: 450 });
    // From finger 2's own last point, this cuts the fruit; from finger 1's it would miss.
    pointer("pointermove", board, { pointerId: 2, x: 800, y: 895 });
    expect(screen.getByText("Score: 1")).toBeInTheDocument();
  });

  it("a pointer that never went down (a mouse just moving) cuts nothing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<FruitChopGame rng={() => 0.5} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    const board = screen.getByLabelText("Fruit Chop play area");
    pointer("pointermove", board, { pointerId: 1, x: 800, y: 5 });
    pointer("pointermove", board, { pointerId: 1, x: 800, y: 895 });
    expect(screen.getByText("Score: 0")).toBeInTheDocument();
  });
});

describe("Brick Breaker", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // The 100 x 75 world on the 1600 x 900 test screen: 12 px a unit, 200 px margins.
  const px = (x: number) => 200 + x * 12;
  const PADDLE_PX_Y = 840;

  it("drag to move the paddle, tap to launch; three missed balls end the game", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onScore = vi.fn();
    render(<BrickBreakerGame rng={() => 0.5} onScore={onScore} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    const board = screen.getByLabelText("Brick Breaker play area");
    expect(screen.getByText("Balls: 3")).toBeInTheDocument();

    // Launch straight up from one side, then move the paddle away so the ball is missed.
    for (const [from, to] of [
      [50, 91],
      [91, 9],
      [9, 91],
    ]) {
      pointer("pointerdown", board, {
        pointerId: 1,
        x: px(from),
        y: PADDLE_PX_Y,
      });
      pointer("pointermove", board, {
        pointerId: 1,
        x: px(to),
        y: PADDLE_PX_Y,
      });
      pointer("pointerup", board, { pointerId: 1, x: px(to), y: PADDLE_PX_Y });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
    }

    const over = screen.getByText(/Game over! Score (\d+)/);
    const score = Number(/Score (\d+)/.exec(over.textContent ?? "")?.[1]);
    expect(score).toBeGreaterThan(0);
    expect(onScore).toHaveBeenCalledWith(score);
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
  });

  it("the arrow keys move the paddle and Space launches", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<BrickBreakerGame rng={() => 0.5} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.getByText(/Tap to launch/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    fireEvent.keyDown(window, { key: " " });
    expect(screen.queryByText(/Tap to launch/)).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(screen.getByText(/^Score: [1-9]\d*$/)).toBeInTheDocument();
  });
});

describe("Air Hockey", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // The 160 x 90 table on the 1600 x 900 test screen: 10 px a unit.
  it("two players: each finger moves the mallet on its own side; a goal counts", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<AirHockeyGame />);
    fireEvent.click(screen.getByRole("button", { name: "Two players" }));
    expect(screen.getByText("Left 0 – 0 Right")).toBeInTheDocument();
    const table = screen.getByLabelText("Air Hockey table");

    // Right player moves out of the way, up into the corner.
    pointer("pointerdown", table, { pointerId: 2, x: 1500, y: 100 });
    // Left player lines up behind the puck, then strikes it toward the right goal.
    pointer("pointerdown", table, { pointerId: 1, x: 600, y: 450 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    pointer("pointermove", table, { pointerId: 1, x: 730, y: 450 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(screen.getByText("Left 1 – 0 Right")).toBeInTheDocument();
  });

  it("against the hub, it's you on the left", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<AirHockeyGame />);
    fireEvent.click(screen.getByRole("button", { name: "Play the hub" }));
    expect(screen.getByText("You 0 – 0 Hub")).toBeInTheDocument();
    expect(screen.getByText(/First to 7/)).toBeInTheDocument();
  });
});

/** The 5 x 5 puzzle from the logic tests: its one answer is (0,0) (1,2) (2,4) (3,1) (4,3). */
const PUP_PUZZLE: Puzzle = {
  size: 5,
  regions: [
    [0, 0, 1, 1, 1],
    [1, 1, 1, 1, 2],
    [1, 1, 1, 1, 2],
    [1, 3, 1, 1, 1],
    [1, 3, 3, 4, 1],
  ],
  solution: [0, 2, 4, 1, 3],
};

describe("Pupdoku", () => {
  afterEach(() => vi.useRealTimers());

  const square = (row: number, col: number) =>
    screen.getByRole("button", {
      name: new RegExp(`^Row ${row}, column ${col},`),
    });

  it("offers board sizes, then a board of that size", async () => {
    const { user } = renderWithUser(<PupdukuGame />);
    // Each size comes plain and easy (one step at a time; user, 2026-12-10).
    for (const size of ["5 × 5", "6 × 6", "7 × 7", "8 × 8"]) {
      expect(screen.getByRole("button", { name: size })).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: `${size} Easy` }),
      ).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "6 × 6" }));
    expect(
      within(screen.getByRole("group", { name: "Pupdoku board" })).getAllByRole(
        "button",
      ),
    ).toHaveLength(36);
  });

  it("a tap marks a cross, a second a puppy, a third clears it; clashing puppies say so", async () => {
    const { user } = renderWithUser(
      <PupdukuGame makePuzzle={() => PUP_PUZZLE} />,
    );
    await user.click(screen.getByRole("button", { name: "5 × 5" }));
    await user.click(square(1, 1));
    expect(square(1, 1)).toHaveAccessibleName("Row 1, column 1, cross");
    await user.click(square(1, 1));
    expect(square(1, 1)).toHaveAccessibleName("Row 1, column 1, puppy");
    await user.click(square(2, 2));
    await user.click(square(2, 2));
    expect(square(1, 1)).toHaveAccessibleName(
      "Row 1, column 1, puppy, clashes",
    );
    expect(square(2, 2)).toHaveAccessibleName(
      "Row 2, column 2, puppy, clashes",
    );
    await user.click(square(2, 2));
    expect(square(2, 2)).toHaveAccessibleName("Row 2, column 2, empty");
    expect(square(1, 1)).toHaveAccessibleName("Row 1, column 1, puppy");
  });

  it("says solved, with the time, and reports the score once", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onScore = vi.fn();
    const { user } = renderWithUser(
      <PupdukuGame makePuzzle={() => PUP_PUZZLE} onScore={onScore} />,
    );
    await user.click(screen.getByRole("button", { name: "5 × 5" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText(/1:0\d/)).toBeInTheDocument();
    for (const [r, c] of PUP_PUZZLE.solution.map((c, r) => [r, c])) {
      await user.click(square(r + 1, c + 1));
      await user.click(square(r + 1, c + 1));
    }
    expect(await screen.findByRole("status")).toHaveTextContent(
      /Solved in 1:0\d/,
    );
    expect(onScore).toHaveBeenCalledTimes(1);
    expect(onScore.mock.calls[0][0]).toBeLessThanOrEqual(440);
    expect(onScore.mock.calls[0][0]).toBeGreaterThan(420);
    expect(square(1, 1)).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "New puzzle" }));
    expect(square(1, 1)).toHaveAccessibleName("Row 1, column 1, empty");
  });

  it("easy mode asks for an easy puzzle, says how to go about it, and keeps it for the next one", async () => {
    const makePuzzle = vi.fn(() => PUP_PUZZLE);
    const { user } = renderWithUser(<PupdukuGame makePuzzle={makePuzzle} />);
    await user.click(screen.getByRole("button", { name: "5 × 5 Easy" }));
    expect(makePuzzle).toHaveBeenLastCalledWith(5, true);
    expect(
      screen.getByText(/some row, column or colour has just one square left/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New puzzle" }));
    expect(makePuzzle).toHaveBeenCalledTimes(2);
    expect(makePuzzle).toHaveBeenLastCalledWith(5, true);
  });

  it("an easy solve scores half", async () => {
    const onScore = vi.fn();
    const { user } = renderWithUser(
      <PupdukuGame makePuzzle={() => PUP_PUZZLE} onScore={onScore} />,
    );
    await user.click(screen.getByRole("button", { name: "5 × 5 Easy" }));
    for (const [r, c] of PUP_PUZZLE.solution.map((c, r) => [r, c])) {
      await user.click(square(r + 1, c + 1));
      await user.click(square(r + 1, c + 1));
    }
    expect(await screen.findByRole("status")).toHaveTextContent(/Solved/);
    expect(onScore.mock.calls[0][0]).toBeLessThanOrEqual(250);
    expect(onScore.mock.calls[0][0]).toBeGreaterThan(240);
  });

  describe("hints, restart, and show solution", () => {
    it("offers Hint, Restart, and Show solution on normal puzzles too", async () => {
      const onScore = vi.fn();
      const { user } = renderWithUser(
        <PupdukuGame makePuzzle={() => PUP_PUZZLE} onScore={onScore} />,
      );
      await user.click(screen.getByRole("button", { name: "5 × 5" }));
      expect(
        screen.getByRole("button", { name: "Hint (+15 s)" }),
      ).toBeInTheDocument();

      // Place a mark, then Restart clears the board without changing the puzzle.
      await user.click(square(1, 1));
      expect(square(1, 1)).toHaveAccessibleName("Row 1, column 1, cross");
      await user.click(screen.getByRole("button", { name: "Restart" }));
      expect(square(1, 1)).toHaveAccessibleName("Row 1, column 1, empty");

      // Show solution fills in all puppies, ends the puzzle, and reports no score.
      await user.click(screen.getByRole("button", { name: "Show solution" }));
      expect(screen.getByRole("status")).toHaveTextContent(/Solution shown/i);
      expect(square(1, 1)).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "Show solution" }),
      ).not.toBeInTheDocument();
      expect(onScore).not.toHaveBeenCalled();
    });

    it("light up the group with one square left, cost 15 seconds, and go on the next tap", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const { user } = renderWithUser(
        <PupdukuGame makePuzzle={() => PUP_PUZZLE} />,
      );
      await user.click(screen.getByRole("button", { name: "5 × 5 Easy" }));
      await user.click(screen.getByRole("button", { name: "Hint (+15 s)" }));

      expect(
        screen.getByText(/This colour has just one square left\./),
      ).toBeInTheDocument();
      expect(square(5, 4)).toHaveAccessibleName("Row 5, column 4, empty, hint");
      expect(square(1, 1)).toHaveAccessibleName("Row 1, column 1, empty");
      expect(screen.getByText(/0:1[5-9]/)).toBeInTheDocument();

      await user.click(square(5, 4));
      expect(
        screen.queryByText(/This colour has just one square left\./),
      ).not.toBeInTheDocument();
      expect(square(5, 4)).toHaveAccessibleName("Row 5, column 4, cross");
    });

    it("point out a puppy that can't be right", async () => {
      const { user } = renderWithUser(
        <PupdukuGame makePuzzle={() => PUP_PUZZLE} />,
      );
      await user.click(screen.getByRole("button", { name: "5 × 5 Easy" }));
      await user.click(square(2, 2));
      await user.click(square(2, 2));
      await user.click(screen.getByRole("button", { name: "Hint (+15 s)" }));

      expect(
        screen.getByText(/That puppy can't be right\./),
      ).toBeInTheDocument();
      expect(square(2, 2)).toHaveAccessibleName("Row 2, column 2, puppy, hint");
    });
  });

  it("reports nothing when closed before it is solved", async () => {
    const onScore = vi.fn();
    const { user, unmount } = renderWithUser(
      <PupdukuGame makePuzzle={() => PUP_PUZZLE} onScore={onScore} />,
    );
    await user.click(screen.getByRole("button", { name: "5 × 5" }));
    await user.click(square(1, 1));
    unmount();
    expect(onScore).not.toHaveBeenCalled();
  });
});

describe("Tag-Team Dash", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("starts a run, jumps on tap, tags to the next hero, and reports score on close", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onScore = vi.fn();
    const { unmount } = render(
      <TagTeamDashGame rng={() => 0.99} onScore={onScore} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    const board = screen.getByLabelText("Tag-Team Dash play area");
    pointer("pointerdown", board, { pointerId: 1, x: 400, y: 400 });

    const tagBtn = screen.getByRole("button", { name: /^TAG / });
    fireEvent.click(tagBtn);
    expect(screen.getByRole("button", { name: "Recharging…" })).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(screen.getByText(/^Score: [1-9]\d*$/)).toBeInTheDocument();
    unmount();
    expect(onScore).toHaveBeenCalled();
  });

  it("with 2 kids picked, a TAG pauses for the next kid, and Go resumes after 3 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<TagTeamDashGame rng={() => 0.99} />);
    const dash = screen.getByRole("button", { name: /^Dash/ });
    const spark = screen.getByRole("button", { name: /^Spark/ });
    expect(dash).toHaveAttribute("aria-pressed", "true");
    expect(spark).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(spark);
    expect(spark).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    fireEvent.click(screen.getByRole("button", { name: /^TAG Spark/ }));
    const handoff = screen.getByRole("dialog", { name: /Spark's turn/ });
    expect(within(handoff).getByRole("button", { name: /^Go/ })).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: /^TAG|Recharging/ }),
    ).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3200);
    });
    const go = within(handoff).getByRole("button", { name: "Go!" });
    expect(go).toBeEnabled();
    fireEvent.click(go);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Recharging…" })).toBeDisabled();
  });
  it("the top bar names every player in the game and highlights who is playing now", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<TagTeamDashGame rng={() => 0.99} />);
    const names = () =>
      within(screen.getByRole("list", { name: "Players" }))
        .getAllByRole("listitem")
        .map((li) => li.textContent);
    const current = () =>
      within(screen.getByRole("list", { name: "Players" }))
        .getAllByRole("listitem")
        .filter((li) => li.getAttribute("aria-current") === "true")
        .map((li) => li.textContent);

    // Solo: the run swaps through all 3 heroes, so all 3 are listed.
    expect(names()).toEqual(["Dash", "Spark", "Scout"]);
    fireEvent.click(screen.getByRole("button", { name: /^Scout/ }));
    expect(names()).toEqual(["Dash", "Scout"]);

    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(current()).toEqual(["Dash"]);
    expect(screen.getByRole("img", { name: "3 hearts" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^TAG Scout/ }));
    expect(current()).toEqual(["Scout"]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3200);
    });
    fireEvent.click(screen.getByRole("button", { name: "Go!" }));
    expect(names()).toEqual(["Dash", "Scout"]);
    expect(current()).toEqual(["Scout"]);
  });
});

describe("Castle Keep", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("each picked kid guards a lane, and the castle falls when one lane's wall is overrun", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<CastleKeepGame rng={() => 0.5} />);
    expect(screen.getByRole("button", { name: /^Dash/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: /^Scout/ }));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    const players = screen.getByRole("list", { name: "Players" });
    expect(within(players).getAllByRole("listitem")).toHaveLength(2);
    expect(
      within(players).getByRole("img", { name: "Dash's wall: 3 of 3 bricks" }),
    ).toBeInTheDocument();
    expect(
      within(players).getByRole("img", { name: "Scout's wall: 3 of 3 bricks" }),
    ).toBeInTheDocument();
    // Tapping the board never breaks the game, wherever it lands.
    pointer("pointerdown", screen.getByLabelText("Castle Keep play area"), {
      pointerId: 1,
      x: 400,
      y: 300,
    });

    // Nobody defends: the walls take hits until one falls.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40_000);
    });
    expect(screen.getByRole("status")).toHaveTextContent(/castle fell/i);
    fireEvent.click(screen.getByRole("button", { name: "Pick players" }));
    expect(screen.getByRole("button", { name: /^Scout/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("Rainbow Bridge", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("gives each picked kid a pad to hold, and the walk ends when the hearts run out", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<RainbowBridgeGame rng={() => 0.5} />);
    fireEvent.click(screen.getByRole("button", { name: /^Spark/ }));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    const players = screen.getByRole("list", { name: "Players" });
    expect(within(players).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("img", { name: "3 hearts" })).toBeInTheDocument();

    const pad = screen.getByRole("button", { name: /Hold Spark's rainbow/ });
    expect(pad).toHaveAttribute("aria-pressed", "false");
    fireEvent.pointerDown(pad);
    expect(pad).toHaveAttribute("aria-pressed", "true");
    fireEvent.pointerUp(pad);
    expect(pad).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: /Hold Dash's rainbow/ }),
    ).toBeInTheDocument();

    // Nobody holds a plank: every gap is a fall.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByRole("status")).toHaveTextContent(/out of hearts/i);
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Pick players" }),
    ).toBeInTheDocument();
  });
});

describe("Pancake Rush", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("runs a 2-minute kitchen for the picked kids, then closes with the team score", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<PancakeRushGame rng={() => 0.5} />);
    fireEvent.click(screen.getByRole("button", { name: /^Scout/ }));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    const players = screen.getByRole("list", { name: "Players" });
    expect(within(players).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("2:00 left")).toBeInTheDocument();
    pointer("pointerdown", screen.getByLabelText("Pancake Rush play area"), {
      pointerId: 1,
      x: 200,
      y: 300,
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(121_000);
    });
    expect(screen.getByRole("status")).toHaveTextContent(/kitchen closed/i);
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Pick players" }),
    ).toBeInTheDocument();
  });
});

describe("Treasure Drop", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("lets up to 3 players join in Co-op or Sibling Vs and runs a 60s round", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<TreasureDropGame rng={() => 0.5} />);
    fireEvent.click(screen.getByRole("button", { name: "All 3 kids" }));
    expect(screen.getByRole("button", { name: "Sibling Vs" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    const board = screen.getByLabelText("Treasure Drop play area");
    pointer("pointerdown", board, { pointerId: 1, x: 300, y: 700 });
    pointer("pointermove", board, { pointerId: 1, x: 900, y: 700 });
    pointer("pointerup", board, { pointerId: 1, x: 900, y: 700 });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_500);
    });
    expect(screen.getByRole("status")).toHaveTextContent(/Team score:/);
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
  });
});
