import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, waitFor } from "@/test/test-utils";
import { AutoDraftButton } from "./auto-draft-button";

setupMswServer();

const WEEK = "2026-12-13";
const TACOS = "00000000-0000-0000-0000-000000000001";
const SOUP = "00000000-0000-0000-0000-000000000002";

function setUp({
  available = true,
  previewStatus = 200,
}: {
  available?: boolean;
  previewStatus?: number;
} = {}) {
  const previews: unknown[] = [];
  const applied: unknown[] = [];
  server.use(
    http.get(`${API_BASE}/meals/auto-draft/status`, () =>
      HttpResponse.json({
        data: {
          available,
          reason: available ? "" : "Auto-Draft unavailable: no model",
        },
        message: "",
      }),
    ),
    http.post(`${API_BASE}/meals/auto-draft/preview`, async ({ request }) => {
      previews.push(await request.json());
      if (previewStatus !== 200) {
        return HttpResponse.json(
          {
            status: previewStatus,
            message:
              "Auto-Draft unavailable: the Claude sign-in has lapsed. On the server, run claude setup-token.",
          },
          { status: previewStatus },
        );
      }
      return HttpResponse.json({
        data: {
          weekStartDate: WEEK,
          days: [
            {
              date: "2026-12-14",
              dayIndex: 1,
              busyEvening: true,
              recipeId: TACOS,
              recipeTitle: "Fish Tacos",
              reason: "Quick for a busy evening",
            },
            {
              date: "2026-12-16",
              dayIndex: 3,
              busyEvening: false,
              recipeId: SOUP,
              recipeTitle: "Taco Soup",
              reason: "Warm and easy",
            },
          ],
          alreadyPlanned: ["2026-12-15"],
        },
        message: "",
      });
    }),
    http.post(`${API_BASE}/meals/auto-draft/apply`, async ({ request }) => {
      applied.push(await request.json());
      return HttpResponse.json({
        data: { added: [3], skipped: [] },
        message: "1 dinner planned",
      });
    }),
  );
  return { previews, applied };
}

describe("AutoDraftButton", () => {
  it("is hidden when Auto-Draft is not set up", async () => {
    setUp({ available: false });
    const { container } = renderWithUser(
      <AutoDraftButton weekStartDate={WEEK} />,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });

  it("previews the week and adds only the dinners kept", async () => {
    const { previews, applied } = setUp();
    const { user } = renderWithUser(<AutoDraftButton weekStartDate={WEEK} />);

    await user.click(
      await screen.findByRole("button", { name: "Auto-draft week" }),
    );

    expect(await screen.findByText("Fish Tacos")).toBeInTheDocument();
    expect(screen.getByText("Quick for a busy evening")).toBeInTheDocument();
    expect(
      screen.getByText(/Tuesday already has a dinner/),
    ).toBeInTheDocument();
    expect(previews).toEqual([{ weekStartDate: WEEK }]);

    await user.click(screen.getByRole("checkbox", { name: /Fish Tacos/ }));
    await user.click(screen.getByRole("button", { name: "Add 1 dinner" }));

    await waitFor(() =>
      expect(applied).toEqual([
        { weekStartDate: WEEK, days: [{ dayIndex: 3, recipeId: SOUP }] },
      ]),
    );
  });

  it("says why when the Claude sign-in has lapsed", async () => {
    setUp({ previewStatus: 503 });
    const { user } = renderWithUser(<AutoDraftButton weekStartDate={WEEK} />);
    await user.click(
      await screen.findByRole("button", { name: "Auto-draft week" }),
    );
    expect(
      await screen.findByText(
        /Auto-Draft unavailable: the Claude sign-in has lapsed/,
      ),
    ).toBeInTheDocument();
  });
});
