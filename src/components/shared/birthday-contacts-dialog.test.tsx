import { describe, expect, it, vi } from "vitest";
import {
  getMockBirthdayContacts,
  seedMockBirthdayContacts,
  setupMswServer,
} from "@/test/mocks/server";
import { renderWithUser, screen, waitFor, within } from "@/test/test-utils";
import { BirthdayContactsDialog } from "./birthday-contacts-dialog";

const GRANDMA = {
  id: "c1",
  name: "Grandma",
  birthday: { month: 3, day: 14, year: 1950 },
  avatarUrl: null,
};

setupMswServer();

describe("BirthdayContactsDialog", () => {
  it("lists relatives and friends A to Z with their birthdays", async () => {
    seedMockBirthdayContacts([
      {
        ...GRANDMA,
        id: "c2",
        name: "Uncle Ben",
        birthday: { month: 1, day: 2 },
      },
      GRANDMA,
    ]);
    renderWithUser(<BirthdayContactsDialog open onOpenChange={vi.fn()} />);

    const list = await screen.findByRole("list", { name: "Birthdays" });
    await waitFor(() =>
      expect(
        within(list)
          .getAllByRole("listitem")
          .map((li) => li.textContent),
      ).toEqual([
        expect.stringContaining("GrandmaMarch 14, 1950"),
        expect.stringContaining("Uncle BenJanuary 2"),
      ]),
    );
  });

  it("adds a birthday without a parent PIN", async () => {
    const { user } = renderWithUser(
      <BirthdayContactsDialog open onOpenChange={vi.fn()} />,
    );
    await user.click(
      await screen.findByRole("button", { name: "Add a birthday" }),
    );
    await user.type(screen.getByLabelText("Name"), "Aunt May");
    await user.selectOptions(screen.getByLabelText("Month"), "July");
    await user.selectOptions(screen.getByLabelText("Day"), "4");
    await user.type(screen.getByLabelText("Year (optional)"), "1972");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("button", { name: "Edit Aunt May" }),
    ).toBeInTheDocument();
    expect(getMockBirthdayContacts()).toEqual([
      expect.objectContaining({
        name: "Aunt May",
        birthday: { month: 7, day: 4, year: 1972 },
      }),
    ]);
  });

  it("opens on the add form when asked to", async () => {
    renderWithUser(
      <BirthdayContactsDialog open onOpenChange={vi.fn()} startAdding />,
    );
    expect(await screen.findByLabelText("Name")).toHaveValue("");
  });

  it("needs a name, a month and a day before it saves", async () => {
    const { user } = renderWithUser(
      <BirthdayContactsDialog open onOpenChange={vi.fn()} startAdding />,
    );
    await user.click(await screen.findByRole("button", { name: "Save" }));
    expect(
      screen.getByText("Type a name and choose the month and day."),
    ).toBeInTheDocument();
    expect(getMockBirthdayContacts()).toEqual([]);
  });

  it("only offers the days the month has", async () => {
    const { user } = renderWithUser(
      <BirthdayContactsDialog open onOpenChange={vi.fn()} startAdding />,
    );
    await user.selectOptions(await screen.findByLabelText("Month"), "February");
    const days = within(screen.getByLabelText("Day"))
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(days.at(-1)).toBe("29");
  });

  it("changes a birthday", async () => {
    seedMockBirthdayContacts([GRANDMA]);
    const { user } = renderWithUser(
      <BirthdayContactsDialog open onOpenChange={vi.fn()} />,
    );
    await user.click(
      await screen.findByRole("button", { name: "Edit Grandma" }),
    );
    expect(screen.getByLabelText("Name")).toHaveValue("Grandma");
    expect(screen.getByLabelText("Year (optional)")).toHaveValue("1950");
    await user.clear(screen.getByLabelText("Name"));
    await user.type(screen.getByLabelText("Name"), "Nana");
    await user.clear(screen.getByLabelText("Year (optional)"));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByRole("button", { name: "Edit Nana" }),
    ).toBeInTheDocument();
    expect(getMockBirthdayContacts()).toEqual([
      expect.objectContaining({
        name: "Nana",
        birthday: { month: 3, day: 14, year: null },
      }),
    ]);
  });

  it("removes a birthday after asking", async () => {
    seedMockBirthdayContacts([GRANDMA]);
    const { user } = renderWithUser(
      <BirthdayContactsDialog open onOpenChange={vi.fn()} />,
    );
    await user.click(
      await screen.findByRole("button", { name: "Remove Grandma" }),
    );
    expect(screen.getByText("Remove Grandma's birthday?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep" }));
    expect(getMockBirthdayContacts()).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Remove Grandma" }));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(getMockBirthdayContacts()).toEqual([]));
    expect(
      await screen.findByText(/No relatives or friends yet/),
    ).toBeInTheDocument();
  });
});
