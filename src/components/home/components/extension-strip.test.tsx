import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import type { ExtensionFeed } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, within } from "@/test/test-utils";
import { ExtensionStrip } from "./extension-strip";

setupMswServer();

function serve(feed: ExtensionFeed) {
  server.use(
    http.get(`${API_BASE}/extensions`, () =>
      HttpResponse.json({ data: feed, message: "" }),
    ),
  );
}

const LATER = "2026-12-14T08:00:00Z";

describe("ExtensionStrip", () => {
  it("shows nothing when no script has sent anything", async () => {
    serve({ widgets: [], notices: [] });
    const { container } = renderWithUser(<ExtensionStrip />);
    // Give the query a moment to settle, then expect an empty render.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });

  it("shows each tile's title, value and detail", async () => {
    serve({
      widgets: [
        {
          source: "pool",
          key: "pump",
          title: "Pool pump",
          value: "Running",
          detail: "3 h 10 min today",
          icon: "pool",
          tone: "ok",
          updatedAt: LATER,
          expiresAt: LATER,
        },
        {
          source: "ups",
          key: "power",
          title: "Power",
          value: "On battery",
          detail: "87%",
          icon: "battery",
          tone: "alert",
          updatedAt: LATER,
          expiresAt: LATER,
        },
      ],
      notices: [],
    });
    renderWithUser(<ExtensionStrip />);

    const strip = await screen.findByRole("region", { name: "Home lab" });
    const tiles = within(strip).getAllByRole("listitem");
    expect(tiles).toHaveLength(2);
    expect(tiles[0]).toHaveTextContent("Pool pump");
    expect(tiles[0]).toHaveTextContent("Running");
    expect(tiles[0]).toHaveTextContent("3 h 10 min today");
    expect(tiles[1]).toHaveAttribute("data-tone", "alert");
  });

  it("puts notices above the tiles, high ones marked urgent", async () => {
    serve({
      widgets: [],
      notices: [
        {
          source: "ups",
          key: "on-battery",
          title: "Power cut: on battery",
          body: "The UPS is on battery at 87%.",
          severity: "high",
          createdAt: LATER,
          expiresAt: LATER,
        },
      ],
    });
    renderWithUser(<ExtensionStrip />);

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Power cut: on battery");
    expect(notice).toHaveTextContent("The UPS is on battery at 87%.");
  });
});
