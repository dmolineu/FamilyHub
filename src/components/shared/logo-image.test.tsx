import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@/test/test-utils";
import { LogoImage } from "./logo-image";

describe("LogoImage", () => {
  it("shows the logo", () => {
    const { container } = render(
      <LogoImage url="https://x.example/kc.png" className="h-6 w-6" />,
    );
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "https://x.example/kc.png",
    );
  });

  it("renders nothing without a url", () => {
    const { container } = render(<LogoImage url={null} />);
    expect(container.querySelector("img")).toBeNull();
  });

  it("drops a logo that fails to load instead of showing a broken image", () => {
    const { container } = render(
      <LogoImage url="https://x.example/dead.png" />,
    );
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
  });

  it("keeps the slot's size when asked, so rows stay lined up", () => {
    const { container } = render(
      <LogoImage
        url="https://x.example/dead.png"
        className="h-6 w-6"
        keepSpace
      />,
    );
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("span.h-6.w-6")).not.toBeNull();
  });
});
