import { encode } from "uqr";
import { describe, expect, it } from "vitest";
import { render, screen } from "@/test/test-utils";
import AuthenticatorQrCode from "./authenticator-qr-code";

const URI =
  "otpauth://totp/FamilyHub:Mom?secret=JBSWY3DPEHPK3PXP&issuer=FamilyHub";

describe("AuthenticatorQrCode", () => {
  it("draws one square for each dark module of the link's QR code", () => {
    render(<AuthenticatorQrCode uri={URI} label="QR code for Mom's app" />);

    const svg = screen.getByRole("img", { name: "QR code for Mom's app" });
    const qr = encode(URI, { border: 2 });
    expect(svg).toHaveAttribute("viewBox", `0 0 ${qr.size} ${qr.size}`);
    const dark = qr.data.flat().filter(Boolean).length;
    const drawn = svg.querySelector("path")?.getAttribute("d") ?? "";
    expect(drawn.match(/M/g)).toHaveLength(dark);
  });

  it("stays dark on light in a dark theme, so phone cameras can read it", () => {
    render(<AuthenticatorQrCode uri={URI} label="QR code" />);

    const svg = screen.getByRole("img", { name: "QR code" });
    expect(svg.querySelector("rect")).toHaveAttribute("fill", "#ffffff");
    expect(svg.querySelector("path")).toHaveAttribute("fill", "#000000");
  });
});
