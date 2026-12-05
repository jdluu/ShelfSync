import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BrandLogo } from "@/components/ui/BrandLogo";

afterEach(cleanup);

describe("BrandLogo", () => {
  it("is announced by name when it stands alone", () => {
    render(<BrandLogo title="ShelfSync" />);
    expect(screen.getByRole("img", { name: "ShelfSync" })).not.toBeNull();
  });

  it("stays silent next to a visible wordmark", () => {
    const { container } = render(<BrandLogo />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws its ink in the current text color so it follows the theme", () => {
    const { container } = render(<BrandLogo />);
    expect(container.querySelector("g")?.getAttribute("stroke")).toBe("currentColor");
  });
});
