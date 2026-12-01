import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CandyIcon } from "../candy-icon";
import { THEMES, type ThemeAssetKey } from "@/lib/themes/theme-registry";
import { ThemeVariantOverride } from "@/lib/themes/theme-variant-provider";
import { resolveUploadTarget } from "@/lib/themes/upload-target";

const newlyCatalogedIcons = [
  "check", "chevron-down", "coach", "copy", "crosshair", "fingerprint",
  "loading", "move", "refresh", "share", "wallet",
] as const;

describe("CandyIcon", () => {
  it.each(newlyCatalogedIcons)("renders %s from its editable catalog entry", (name) => {
    const assets = THEMES["candy-forest"].assets;
    const key = `shared.${name}` as ThemeAssetKey;
    const original = assets[key];
    expect(resolveUploadTarget("candy-forest", key, "default")).toMatchObject({
      ok: true, root: "web", basename: `/art/redesign/icons/${name}`, derivedFrom: null,
    });
    try {
      // Different paths prove the renderer uses the registry, not its old
      // composed /art/redesign/icons/${name} fallback.
      assets[key] = { default: "/art/test-default", pro: "/art/test-pro" };
      const view = render(
        <ThemeVariantOverride variant="default">
          <CandyIcon name={name} label="Icon" />
        </ThemeVariantOverride>,
      );
      expect(view.getByAltText("Icon")).toHaveAttribute("src", "/art/test-default.png");
      view.rerender(
        <ThemeVariantOverride variant="pro">
          <CandyIcon name={name} label="Icon" />
        </ThemeVariantOverride>,
      );
      expect(view.getByAltText("Icon")).toHaveAttribute("src", "/art/test-pro.png");
      assets[key] = { default: "/art/test-default", pro: { mode: "none" } };
      view.rerender(
        <ThemeVariantOverride variant="pro">
          <CandyIcon name={name} label="Icon" />
        </ThemeVariantOverride>,
      );
      expect(view.container.querySelector("picture")).toBeNull();
    } finally {
      assets[key] = original;
    }
  });

  it("renders the AVIF/WebP/PNG source chain for the given sprite name", () => {
    const { container } = render(<CandyIcon name="star" />);
    const sources = container.querySelectorAll("source");
    expect(sources).toHaveLength(2);
    expect(sources[0]).toHaveAttribute("srcset", "/art/redesign/icons/star.avif");
    expect(sources[0]).toHaveAttribute("type", "image/avif");
    expect(sources[1]).toHaveAttribute("srcset", "/art/redesign/icons/star.webp");
    expect(sources[1]).toHaveAttribute("type", "image/webp");

    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "/art/redesign/icons/star.png");
  });

  it("marks the image as decorative when no label is provided", () => {
    const { container } = render(<CandyIcon name="crown" />);
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).toHaveAttribute("alt", "");
  });

  it("exposes the label as accessible alt text when provided", () => {
    render(<CandyIcon name="trophy" label="Trophy earned" />);
    const img = screen.getByAltText("Trophy earned");
    expect(img).toBeInTheDocument();
    expect(img).not.toHaveAttribute("aria-hidden");
  });

  it("merges user className onto the <picture> wrapper", () => {
    const { container } = render(
      <CandyIcon name="shield" className="h-6 w-6 text-amber-400" />
    );
    const picture = container.querySelector("picture");
    expect(picture?.className).toContain("candy-icon");
    expect(picture?.className).toContain("inline-block");
    expect(picture?.className).toContain("h-6");
    expect(picture?.className).toContain("w-6");
  });
});
