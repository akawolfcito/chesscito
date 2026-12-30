import { describe, expect, it } from "vitest";
import { LinksPage } from "@/components/products/links-page";
import { renderWithIntl, screen } from "@/test-utils/render-with-intl";

const STORE_AND_WEB_LINKS = [
  "https://play.google.com/store/apps/details?id=com.chesscito.learn",
  "https://www.amazon.com/dp/B0HX6PPBLM/ref=nosim?tag=akawolfcito-20",
  "/api/enter?mode=play",
  "/api/enter?mode=learn",
];

describe("/links page", () => {
  it.each([
    ["en", "/", "Play Chesscito", "Learn Chess"],
    ["es", "/es", "Jugar Chesscito", "Aprender ajedrez"],
  ] as const)("offers the four products in order (%s), without MiniPay", (locale, home, play, learn) => {
    const { container } = renderWithIntl(<LinksPage />, { locale });
    const hrefs = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs.slice(0, 5)).toEqual([home, ...STORE_AND_WEB_LINKS]);
    expect(screen.getByRole("link", { name: play })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: learn })).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/minipay/i);
  });
});
