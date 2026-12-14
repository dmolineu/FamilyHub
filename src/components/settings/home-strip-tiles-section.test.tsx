import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { ExtensionTile } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, waitFor, within } from "@/test/test-utils";
import { HomeStripTilesSection } from "./home-strip-tiles-section";

setupMswServer();

const TILES: ExtensionTile[] = [
  {
    source: "plugs",
    key: "noise",
    title: "Noise machine",
    value: "On",
    icon: "plug",
    visible: false,
  },
  {
    source: "plugs",
    key: "lamp",
    title: "Lamp",
    value: "Off",
    icon: "plug",
    visible: true,
  },
  {
    source: "pool",
    key: "pump",
    title: "Pool pump",
    value: "Running 75%",
    icon: "pool",
    visible: true,
  },
];

describe("HomeStripTilesSection", () => {
  beforeEach(() => {
    server.use(
      http.get(`${API_BASE}/extensions/tiles`, () =>
        HttpResponse.json({ data: TILES, message: "" }),
      ),
    );
  });

  it("lists each tile under its source with whether the wall shows it", async () => {
    renderWithUser(<HomeStripTilesSection />);
    const plugs = await screen.findByRole("group", { name: "Smart plugs" });
    expect(
      within(plugs).getByRole("switch", { name: /noise machine/i }),
    ).not.toBeChecked();
    expect(within(plugs).getByRole("switch", { name: /lamp/i })).toBeChecked();
    const pool = screen.getByRole("group", { name: "Pool" });
    expect(
      within(pool).getByRole("switch", { name: /pool pump/i }),
    ).toBeChecked();
    expect(within(pool).getByText("Running 75%")).toBeInTheDocument();
  });

  it("shows a plug on the wall when a parent turns it on", async () => {
    let sent: { path: string; body: unknown } | null = null;
    server.use(
      http.put(
        `${API_BASE}/extensions/tiles/:source/:key`,
        async ({ request, params }) => {
          sent = {
            path: `${params.source}/${params.key}`,
            body: await request.json(),
          };
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );
    const { user } = renderWithUser(<HomeStripTilesSection />);
    await user.click(
      await screen.findByRole("switch", { name: /noise machine/i }),
    );
    await waitFor(() =>
      expect(sent).toEqual({ path: "plugs/noise", body: { visible: true } }),
    );
  });

  it("says when no home-lab script has sent a tile", async () => {
    server.use(
      http.get(`${API_BASE}/extensions/tiles`, () =>
        HttpResponse.json({ data: [], message: "" }),
      ),
    );
    renderWithUser(<HomeStripTilesSection />);
    expect(
      await screen.findByText(/no home-lab tiles yet/i),
    ).toBeInTheDocument();
  });

  it("says so when a choice doesn't save", async () => {
    server.use(
      http.put(`${API_BASE}/extensions/tiles/:source/:key`, () =>
        HttpResponse.json(
          { message: "Parent unlock required" },
          { status: 403 },
        ),
      ),
    );
    const { user } = renderWithUser(<HomeStripTilesSection />);
    await user.click(await screen.findByRole("switch", { name: /lamp/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/didn't save/i);
  });
});
