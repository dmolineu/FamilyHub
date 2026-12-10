import { describe, expect, it, vi } from "vitest";
import { setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen } from "@/test/test-utils";
import { EventFormModal } from "./event-form-modal";

setupMswServer();

describe("EventFormModal", () => {
  it("adding an event offers to add a birthday instead, which opens the birthdays form", async () => {
    const onClose = vi.fn();
    const { user } = renderWithUser(
      <EventFormModal mode="add" isOpen onClose={onClose} onSubmit={vi.fn()} />,
    );
    await user.click(
      await screen.findByRole("button", { name: "Add a birthday instead" }),
    );
    // Two lazy pieces load here (the form, then the birthdays editor): slow under a full run.
    expect(
      await screen.findByLabelText("Name", undefined, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Month")).toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
  });

  it("editing an event doesn't offer it", async () => {
    renderWithUser(
      <EventFormModal
        mode="edit"
        isOpen
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        event={{
          id: "e1",
          title: "Dentist",
          startTime: "8:00 AM",
          endTime: "8:30 AM",
          date: new Date(2026, 11, 3),
          memberId: "m1",
          isAllDay: false,
        }}
      />,
    );
    await screen.findByRole("heading", { name: "Edit Event" });
    expect(
      screen.queryByRole("button", { name: "Add a birthday instead" }),
    ).not.toBeInTheDocument();
  });
});
