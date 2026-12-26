import { act, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameSoundStore } from "@/stores/game-sound-store";
import { useTriviaStore } from "@/stores/trivia-store";
import { renderWithUser, seedFamilyStore } from "@/test/test-utils";
import { TRIVIA_QUESTIONS } from "./logic/trivia-questions";
import { TriviaGame } from "./trivia-game";

const FAMILY = [
  { id: "p1", name: "Pat", color: "coral" as const, role: "PARENT" as const },
  {
    id: "k1",
    name: "Robin",
    color: "teal" as const,
    role: "KID" as const,
    birthday: { month: 1, day: 2, year: 2012 },
  },
  { id: "k2", name: "Sky", color: "pink" as const, role: "KID" as const },
  { id: "k3", name: "Lee", color: "yellow" as const, role: "KID" as const },
];

/** The question on the screen now. */
function shown() {
  const text = screen.getByRole("heading", { level: 3 }).textContent;
  const question = TRIVIA_QUESTIONS.find((q) => q.text === text);
  if (!question) throw new Error(`not one of the questions: ${text}`);
  return question;
}
const answerButton = (text: string) =>
  within(screen.getByRole("group", { name: "Answers" }))
    .getAllByRole("button")
    .find((b) => b.dataset.answer === text) as HTMLElement;

describe("Trivia Trio", () => {
  beforeEach(() => seedFamilyStore({ members: FAMILY }));
  afterEach(() => vi.unstubAllGlobals());

  it("starts with all three kids in, each at a level that suits them", async () => {
    const { user } = renderWithUser(<TriviaGame />);
    for (const name of ["Robin", "Sky", "Lee"]) {
      expect(
        screen.getByRole("button", { name: `${name} plays` }),
      ).toHaveAttribute("aria-pressed", "true");
    }
    const levels = (name: string) =>
      within(screen.getByRole("group", { name: `${name}'s questions` }));
    expect(levels("Robin").getByRole("button", { name: "10+" })).toBePressed();
    expect(levels("Sky").getByRole("button", { name: "8–9" })).toBePressed();
    expect(levels("Lee").getByRole("button", { name: "5–7" })).toBePressed();

    await user.click(screen.getByRole("button", { name: "Sky plays" }));
    await user.click(screen.getByRole("button", { name: "Start" }));
    const players = screen.getByRole("list", { name: "Players" });
    expect(within(players).getAllByRole("listitem")).toHaveLength(2);
  });

  it("keeps somebody in the game", async () => {
    const { user } = renderWithUser(<TriviaGame />);
    for (const name of ["Robin", "Sky", "Lee"]) {
      await user.click(screen.getByRole("button", { name: `${name} plays` }));
    }
    expect(
      screen.getAllByRole("button", { name: /plays$/, pressed: true }),
    ).toHaveLength(1);
  });

  it("remembers a changed level and favorite topics on this screen", async () => {
    const { user, unmount } = renderWithUser(<TriviaGame />);
    const sky = screen.getByRole("group", { name: "Sky's questions" });
    await user.click(within(sky).getByRole("button", { name: "5–7" }));
    await user.click(
      screen.getByRole("button", { name: /^Sky's favorite topics/ }),
    );
    const topics = screen.getByRole("group", { name: "What does Sky like?" });
    for (const on of within(topics).getAllByRole("button", { pressed: true })) {
      await user.click(on);
    }
    await user.click(within(topics).getByRole("button", { name: /Space/ }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(useTriviaStore.getState().choices.k2).toEqual({
      level: "little",
      likes: ["space"],
    });
    unmount();
    renderWithUser(<TriviaGame />);
    expect(
      screen.getByRole("button", { name: "Sky's favorite topics: Space" }),
    ).toBeInTheDocument();
  });

  it("takes turns, cheers a right answer and gives a second try after a wrong one", async () => {
    const { user } = renderWithUser(<TriviaGame playerMemberId="k2" />);
    await user.click(screen.getByRole("button", { name: "Start" }));
    // Whoever's play time it is begins.
    expect(screen.getByText("Sky's turn")).toBeInTheDocument();
    const first = shown();
    expect(first.level).toBe("middle");
    await user.click(answerButton(first.right));
    expect(screen.getByRole("status")).toHaveTextContent(/2 stars/);
    expect(answerButton(first.wrong[0])).toBeDisabled();
    expect(useTriviaStore.getState().seen).toEqual([first.id]);

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Lee's turn")).toBeInTheDocument();
    const second = shown();
    expect(second.level).toBe("little");
    await user.click(answerButton(second.wrong[0]));
    expect(screen.getByRole("status")).toHaveTextContent(/one more try/i);
    expect(answerButton(second.wrong[0])).toBeDisabled();
    await user.click(answerButton(second.wrong[1]));
    expect(screen.getByRole("status")).toHaveTextContent(second.right);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Robin's turn")).toBeInTheDocument();
  });

  it("takes wrong answers away once", async () => {
    const { user } = renderWithUser(<TriviaGame playerMemberId="k1" />);
    await user.click(screen.getByRole("button", { name: "Start" }));
    const question = shown();
    const help = screen.getByRole("button", { name: "Fewer answers" });
    await user.click(help);
    expect(help).toBeDisabled();
    const open = within(screen.getByRole("group", { name: "Answers" }))
      .getAllByRole("button")
      .filter((b) => !(b as HTMLButtonElement).disabled);
    expect(open).toHaveLength(2);
    expect(answerButton(question.right)).toBeEnabled();
  });

  it("plays to the end, with a question for the whole team, and starts again", async () => {
    const { user } = renderWithUser(<TriviaGame />);
    await user.click(screen.getByRole("button", { name: "3 each" }));
    await user.click(screen.getByRole("button", { name: "Start" }));
    for (let i = 0; i < 10; i++) {
      expect(screen.getByText(`Question ${i + 1} of 10`)).toBeInTheDocument();
      if (i === 9) expect(screen.getByText("All together!")).toBeVisible();
      await user.click(answerButton(shown().right));
      await user.click(
        screen.getByRole("button", {
          name: i === 9 ? "See the stars" : "Next",
        }),
      );
    }
    expect(screen.getByRole("status")).toHaveTextContent("24 stars together");
    expect(screen.getByText("Robin, 8 stars")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Play again" }));
    expect(screen.getByText("Question 1 of 10")).toBeInTheDocument();
  });

  it("answers with the number keys too", async () => {
    const { user } = renderWithUser(<TriviaGame />);
    await user.click(screen.getByRole("button", { name: "Start" }));
    const buttons = within(
      screen.getByRole("group", { name: "Answers" }),
    ).getAllByRole("button");
    const at = buttons.findIndex((b) => b.dataset.answer === shown().right);
    await user.keyboard(String(at + 1));
    expect(screen.getByRole("status")).toHaveTextContent(/2 stars/);
  });

  describe("reading aloud", () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    beforeEach(() => {
      speak.mockClear();
      cancel.mockClear();
      vi.stubGlobal("speechSynthesis", { speak, cancel });
      vi.stubGlobal(
        "SpeechSynthesisUtterance",
        class {
          rate = 1;
          constructor(public text: string) {}
        },
      );
    });

    it("reads by itself for the youngest, on a tap for the others, never when muted", async () => {
      const { user, unmount } = renderWithUser(
        <TriviaGame playerMemberId="k3" />,
      );
      await user.click(screen.getByRole("button", { name: "Start" }));
      const question = shown();
      expect(speak).toHaveBeenCalledTimes(1);
      const said = speak.mock.calls[0][0].text as string;
      expect(said).toContain(question.text);
      expect(said).not.toMatch(/\p{Extended_Pictographic}/u);

      await user.click(answerButton(question.right));
      expect(cancel).toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(screen.getByText("Robin's turn")).toBeInTheDocument();
      expect(speak).toHaveBeenCalledTimes(1);
      await user.click(screen.getByRole("button", { name: "Read it to me" }));
      expect(speak).toHaveBeenCalledTimes(2);

      act(() => useGameSoundStore.setState({ muted: true }));
      expect(
        screen.getByRole("button", { name: "Read it to me" }),
      ).toBeDisabled();
      cancel.mockClear();
      unmount();
      expect(cancel).toHaveBeenCalled();
    });
  });

  it("has no read button where the browser can't speak", async () => {
    vi.stubGlobal("speechSynthesis", undefined);
    const { user } = renderWithUser(<TriviaGame />);
    await user.click(screen.getByRole("button", { name: "Start" }));
    expect(
      screen.queryByRole("button", { name: "Read it to me" }),
    ).not.toBeInTheDocument();
  });
});
