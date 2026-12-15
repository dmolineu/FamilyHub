import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { TrustedPhoneSummary } from "@/lib/types";
import { useDeviceOwnerStore, useTrustedPhoneStore } from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { TrustedPhones } from "./trusted-phones";

setupMswServer();

const phone = (id: string, memberId: string): TrustedPhoneSummary => ({
  id,
  memberId,
  label: "Android phone",
  createdAt: "2026-12-14T18:00:00Z",
  lastUsedAt: null,
});

describe("TrustedPhones", () => {
  let phones: TrustedPhoneSummary[];

  beforeEach(() => {
    phones = [];
    seedFamilyStore({
      members: [
        {
          id: "mom",
          name: "Mom",
          color: "coral",
          role: "PARENT",
          hasPin: true,
        },
        {
          id: "dad",
          name: "Dad",
          color: "green",
          role: "PARENT",
          hasPin: true,
        },
        { id: "sam", name: "Sam", color: "pink", role: "PARENT" },
        { id: "maya", name: "Maya", color: "teal", role: "KID" },
      ],
    });
    server.use(
      http.get(`${API_BASE}/family/trusted-phones`, () =>
        HttpResponse.json({ data: phones, message: "" }),
      ),
      http.delete(`${API_BASE}/family/trusted-phones/:id`, ({ params }) => {
        phones = phones.filter((p) => p.id !== params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
  });

  const own = (ownerMemberId: string | null) =>
    useDeviceOwnerStore.setState({ ownerMemberId });

  it("says nothing about PINs on the shared wall or a kid's phone", () => {
    own("maya");
    const { container } = renderWithUser(<TrustedPhones />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says one PIN is all it takes on a parent's own phone", () => {
    own("mom");
    renderWithUser(<TrustedPhones />);
    expect(screen.getByText(/Enter your PIN once more/)).toBeInTheDocument();
  });

  it("says a parent without a PIN must set one", () => {
    own("sam");
    renderWithUser(<TrustedPhones />);
    expect(screen.getByText(/Set a PIN on your profile/)).toBeInTheDocument();
  });

  it("says what still asks once the phone is trusted", () => {
    own("mom");
    useTrustedPhoneStore.setState({
      phone: { id: "p1", token: "tp_x", memberId: "mom" },
    });
    renderWithUser(<TrustedPhones />);
    expect(
      screen.getByText(/This phone doesn't ask for your PIN/),
    ).toHaveTextContent(/deleting a photo/);
  });

  it("lists every trusted phone and cuts off a lost one", async () => {
    phones = [phone("p1", "mom"), phone("p2", "dad")];
    own("mom");
    useTrustedPhoneStore.setState({
      phone: { id: "p1", token: "tp_x", memberId: "mom" },
    });
    const { user } = renderWithUser(<TrustedPhones />);

    expect(await screen.findByText(/This phone$/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Remove Mom's/ }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Remove Dad's Android phone" }),
    );
    await waitFor(() =>
      expect(screen.queryByText(/Dad's Android phone/)).not.toBeInTheDocument(),
    );
    expect(phones.map((p) => p.id)).toEqual(["p1"]);
  });

  it("lets the shared wall remove a lost phone too", async () => {
    phones = [phone("p2", "dad")];
    own(null);
    renderWithUser(<TrustedPhones />);
    expect(
      await screen.findByRole("button", { name: "Remove Dad's Android phone" }),
    ).toBeInTheDocument();
  });
});
