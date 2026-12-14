import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMockPhotos, setupMswServer } from "@/test/mocks/server";
import { render } from "@/test/test-utils";
import { GardenGrowGame } from "./garden-grow-game";

setupMswServer();

/** jsdom has no canvas drawing: the playfield is laid out by hand, drawing does nothing. */
function fakeCanvasLayout() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
}

/** A 2D context that accepts every call, for painting the picture to save. */
function permissiveContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop() {} };
  return new Proxy(
    {},
    {
      get: (_t, prop) =>
        prop === "createLinearGradient" || prop === "createRadialGradient"
          ? () => gradient
          : () => undefined,
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
}

async function playRound() {
  fireEvent.click(screen.getByRole("button", { name: /^Spark/ }));
  fireEvent.click(screen.getByRole("button", { name: "Start" }));
  const players = screen.getByRole("list", { name: "Players" });
  expect(within(players).getAllByRole("listitem")).toHaveLength(2);
  expect(screen.getByText("1:30 left")).toBeInTheDocument();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(91_000);
  });
  expect(screen.getByRole("status")).toHaveTextContent(/garden's done/i);
}

describe("Garden Grow", () => {
  beforeEach(fakeCanvasLayout);
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("plays a calm 90-second round, then saves the garden to the family's photos", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<GardenGrowGame rng={() => 0.5} />);
    await playRound();
    expect(getMockPhotos()).toHaveLength(0);

    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(
      () =>
        permissiveContext() as unknown as ReturnType<
          HTMLCanvasElement["getContext"]
        >,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
      done(new Blob(["garden"], { type: "image/jpeg" })),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save to Photos" }));
    expect(await screen.findByText("Saved to Photos")).toBeInTheDocument();
    expect(getMockPhotos()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Save to Photos" })).toBeNull();
    expect(screen.getByRole("button", { name: "Again" })).toBeInTheDocument();
  });

  it("says so, and saves nothing, when the picture can't be made", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<GardenGrowGame rng={() => 0.5} />);
    await playRound();
    fireEvent.click(screen.getByRole("button", { name: "Save to Photos" }));
    expect(
      await screen.findByText(/couldn't save the picture/i),
    ).toBeInTheDocument();
    expect(getMockPhotos()).toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Save to Photos" }),
    ).toBeEnabled();
  });
});
