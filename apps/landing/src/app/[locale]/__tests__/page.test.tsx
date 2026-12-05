import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithIntl } from "@/test-utils/render-with-intl";

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));

async function renderPage() {
  const { default: Page } = await import("@/app/[locale]/page");
  return renderWithIntl(await Page({ params: Promise.resolve({ locale: "en" }) }));
}

describe("[locale] onboarding page", () => {
  it("shows both products directly for a first-time visitor", async () => {
    document.cookie = "chesscito_onboarded=; max-age=0";
    document.cookie = "chesscito_preferred_mode=; max-age=0";
    await renderPage();
    expect(screen.queryByRole("button", { name: /next slide/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Learn" })).toHaveAttribute("href", "/api/enter?mode=learn");
    expect(screen.getByRole("link", { name: "Play" })).toHaveAttribute("href", "/api/enter?mode=play");
  });

  it("shows both products when the cookie is missing its mode", async () => {
    document.cookie = "chesscito_onboarded=; max-age=0";
    document.cookie = "chesscito_preferred_mode=; max-age=0";
    document.cookie = "chesscito_onboarded=true";
    await renderPage();
    expect(screen.queryByRole("button", { name: /next slide/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Learn" })).toHaveAttribute("href", "/api/enter?mode=learn");
    expect(screen.getByRole("link", { name: "Play" })).toHaveAttribute("href", "/api/enter?mode=play");
    expect(screen.queryByText(/last used/i)).not.toBeInTheDocument();
  });

  /**
   * There is no second screen any more. A returning visitor gets the same
   * carousel, opened on the choice slide with their previous pick labelled —
   * which is why this can be a plain render assertion now, where it used to
   * have to inspect the returned element because `WelcomeBack` was an async
   * Server Component the test renderer could not mount.
   */
  it("preserves the last used label for a returning visitor", async () => {
    document.cookie = "chesscito_onboarded=; max-age=0";
    document.cookie = "chesscito_preferred_mode=; max-age=0";
    document.cookie = "chesscito_onboarded=true";
    document.cookie = "chesscito_preferred_mode=learn";
    await renderPage();

    expect(screen.queryByText("4 of 4")).not.toBeInTheDocument();
    expect(screen.getByText(/last used/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /learn/i })).toHaveAttribute(
      "href",
      "/api/enter?mode=learn",
    );
  });
});
