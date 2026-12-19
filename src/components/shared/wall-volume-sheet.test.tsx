import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WallVolumeSheet } from "./wall-volume-sheet";

const getScreenVolume = vi.fn();
const setScreenVolume = vi.fn();

vi.mock("@/lib/games-agent", () => ({
  getScreenVolume: (...args: unknown[]) => getScreenVolume(...args),
  setScreenVolume: (...args: unknown[]) => setScreenVolume(...args),
}));

vi.mock("@/components/chores/parent-pin-pad", () => ({
  ParentPinPad: ({
    prompt,
    submitLabel,
    onSubmit,
  }: {
    prompt: string;
    submitLabel: string;
    onSubmit: () => Promise<void>;
  }) => (
    <div data-testid="mock-parent-pin-pad">
      <span>{prompt}</span>
      <button type="button" onClick={() => void onSubmit()}>
        {submitLabel}
      </button>
    </div>
  ),
}));

describe("WallVolumeSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getScreenVolume.mockResolvedValue({ volume: 70, muted: false });
    setScreenVolume.mockImplementation(
      async (opts: { volume?: number; toggleMute?: boolean }) => ({
        volume: opts.volume ?? 70,
        muted: Boolean(opts.toggleMute),
      }),
    );
  });

  it("adjusts volume up to 75% without requiring a parent PIN", async () => {
    render(<WallVolumeSheet isOpen onClose={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByTestId("wall-volume-value")).toHaveTextContent("70%"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Volume up" }));
    await waitFor(() =>
      expect(setScreenVolume).toHaveBeenCalledWith({
        volume: 75,
        maxVolume: 75,
      }),
    );
    expect(screen.queryByTestId("mock-parent-pin-pad")).not.toBeInTheDocument();
  });

  it("requires a parent PIN to raise volume above 75%", async () => {
    getScreenVolume.mockResolvedValue({ volume: 75, muted: false });
    render(<WallVolumeSheet isOpen onClose={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByTestId("wall-volume-value")).toHaveTextContent("75%"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Volume up" }));
    expect(setScreenVolume).not.toHaveBeenCalled();
    expect(screen.getByTestId("mock-parent-pin-pad")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Set volume to 80%" }));
    await waitFor(() =>
      expect(setScreenVolume).toHaveBeenCalledWith({
        volume: 80,
        maxVolume: 100,
      }),
    );
  });

  it("toggles mute without requiring a parent PIN", async () => {
    render(<WallVolumeSheet isOpen onClose={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByTestId("wall-volume-value")).toHaveTextContent("70%"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    await waitFor(() =>
      expect(setScreenVolume).toHaveBeenCalledWith({ toggleMute: true }),
    );
  });
});
