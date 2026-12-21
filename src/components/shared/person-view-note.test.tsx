import { useThemeStore } from "@/stores/theme-store";
import { renderWithUser, screen, seedFamilyStore } from "@/test/test-utils";
import { PersonViewNote } from "./person-view-note";

describe("PersonViewNote", () => {
  beforeEach(() => {
    seedFamilyStore({
      members: [{ id: "leo", name: "Leo", color: "coral" }],
    });
  });

  it("shows nothing while the whole family is shown", () => {
    renderWithUser(<PersonViewNote detail="Leo's chores" />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("names the person shown and what the page narrows to, and goes back to everyone", async () => {
    useThemeStore.getState().showPerson({
      memberId: "leo",
      selection: { kind: "builtin", id: "midnight" },
      lastActiveAt: Date.now(),
    });
    const { user } = renderWithUser(
      <PersonViewNote detail={(name) => `${name}'s chores and anyone's`} />,
    );

    const note = screen.getByRole("region", { name: "Leo's view" });
    expect(note).toHaveTextContent("Leo's chores and anyone's");
    await user.click(screen.getByRole("button", { name: "Show everyone" }));
    expect(useThemeStore.getState().person).toBeNull();
  });
});
