import { describe, expect, it, vi } from "vitest";
import { setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen } from "@/test/test-utils";
import { ThermostatSheet } from "./thermostat-sheet";

setupMswServer();

describe("ThermostatSheet", () => {
  it("closes with a button: the wall has no Escape key", async () => {
    const onClose = vi.fn();
    const { user } = renderWithUser(<ThermostatSheet onClose={onClose} />);
    expect(
      screen.getByRole("heading", { name: "Thermostat" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
