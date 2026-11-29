import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { MemberHatSection } from "./member-hat-section";

setupMswServer();

const MAYA: FamilyMember = { id: "maya", name: "Maya", color: "teal" };

describe("MemberHatSection", () => {
  let sent: Array<{ hat: string | null }>;

  beforeEach(() => {
    sent = [];
    server.use(
      http.put(
        `${API_BASE}/family/members/:id/hat`,
        async ({ params, request }) => {
          const body = (await request.json()) as { hat: string | null };
          sent.push(body);
          return HttpResponse.json({
            data: { ...MAYA, id: params.id, hat: body.hat },
          });
        },
      ),
    );
  });

  it("starts with no hat and puts one on", async () => {
    seedFamilyStore({ members: [MAYA] });
    const { user } = renderWithUser(<MemberHatSection memberId="maya" />);
    expect(screen.getByRole("radio", { name: "No hat" })).toBeChecked();

    await user.click(screen.getByRole("radio", { name: "Santa hat" }));

    await waitFor(() => expect(sent).toEqual([{ hat: "santa" }]));
    expect(screen.getByRole("radio", { name: "Santa hat" })).toBeChecked();
  });

  it("takes a hat off", async () => {
    seedFamilyStore({ members: [{ ...MAYA, hat: "crown" }] });
    const { user } = renderWithUser(<MemberHatSection memberId="maya" />);
    expect(screen.getByRole("radio", { name: "Crown" })).toBeChecked();

    await user.click(screen.getByRole("radio", { name: "No hat" }));

    await waitFor(() => expect(sent).toEqual([{ hat: null }]));
  });
});
