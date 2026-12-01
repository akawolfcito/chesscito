/** Local mocked UI evidence. No production purchases, remote services or wallet signatures. */
import { test, expect, type Page } from "@playwright/test";

const OUT = "../../output/playwright/cosmetics";

async function capture(page: Page, name: string) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map((image) => image.decode().catch(() => {})));
    await Promise.all(document.getAnimations().filter((animation) => animation.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => {})));
  });
  await page.screenshot({ path: `${OUT}/${name}`, fullPage: true, animations: "disabled" });
}

test.beforeEach(async ({ page, baseURL }) => {
  const local = new URL(baseURL!).origin;
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== local && !["data:", "blob:"].includes(url.protocol)) return route.abort();
    return route.continue();
  });
});

test("Shop → Preview → Buy → Owned → Equip → Equipped → free board", async ({ page }) => {
  await page.goto("/dev/cosmetic-shop");
  await expect(page.getByText("Local mocked fixture — no real purchases")).toBeVisible();
  const fixture = page.getByTestId("cosmetic-fixture");
  const gameplay = page.getByTestId("equipped-board");
  const defaultFrame = await gameplay.locator('picture[data-theme-slot="board.frame"] img').getAttribute("src");
  const rootTiles = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--theme-board-tile-light"));
  await capture(page, "01-free-board.png");
  await page.getByRole("button", { name: "Open Shop" }).click();
  await expect(page.getByText("Celestial Board")).toBeVisible();
  await capture(page, "02-shop.png");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByRole("group", { name: "Preview Celestial Board" })).toBeVisible();
  expect(await gameplay.locator('picture[data-theme-slot="board.frame"] img').getAttribute("src")).toBe(defaultFrame);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--theme-board-tile-light"))).toBe(rootTiles);
  await capture(page, "03-preview.png");
  await page.getByRole("button", { name: "Buy for 15 Peones" }).click();
  await expect(page.getByText("Owned", { exact: true })).toBeVisible();
  await expect(fixture).toHaveAttribute("data-fixture-debits", "1");
  await expect(page.getByText("Your balance: 15 Peones")).toBeVisible();
  await capture(page, "04-owned.png");
  await page.getByRole("button", { name: "Equip", exact: true }).click();
  await expect(page.getByRole("button", { name: "Equipped", exact: true })).toBeDisabled();
  await capture(page, "05-equipped-shop.png");
  await page.getByRole("button", { name: "Close shop", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(gameplay.locator('picture[data-cosmetic-frame] img')).toHaveAttribute("src", /\/api\/dev\/cosmetic-assets\/frame\.png/);
  await capture(page, "06-equipped-game.png");
  await page.getByRole("button", { name: "Open Shop" }).click();
  await page.getByRole("button", { name: "Use free board" }).click();
  await expect(page.getByRole("button", { name: "Free board equipped" })).toBeDisabled();
  await page.getByRole("button", { name: "Close shop", exact: true }).click();
  await expect(gameplay.locator('picture[data-theme-slot="board.frame"] img')).toHaveAttribute("src", defaultFrame!);
  await expect(fixture).toHaveAttribute("data-fixture-debits", "1");
  await capture(page, "07-restored.png");
});

test("temporary art remains preview-only", async ({ page }) => {
  await page.goto("/dev/cosmetic-shop?scenario=placeholder");
  await page.getByRole("button", { name: "Open Shop" }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByRole("button", { name: "Buy for 15 Peones" })).toBeDisabled();
  await expect(page.getByTestId("cosmetic-fixture")).toHaveAttribute("data-fixture-debits", "0");
});

test("catalog outage leaves the free gameplay board operational", async ({ page }) => {
  await page.goto("/dev/cosmetic-shop?scenario=unavailable");
  await page.getByRole("button", { name: "Open Shop" }).click();
  await expect(page.getByText("Board styles are temporarily unavailable. You can keep playing.")).toBeVisible();
  await page.getByRole("button", { name: "Close shop", exact: true }).click();
  await expect(page.getByTestId("equipped-board").getByRole("gridcell")).toHaveCount(64);
});

test("insufficient Peones never creates a debit", async ({ page }) => {
  await page.goto("/dev/cosmetic-shop?scenario=insufficient");
  await page.getByRole("button", { name: "Open Shop" }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByRole("button", { name: "Get Peones", exact: true })).toBeVisible();
  await expect(page.getByText("You need more Peones to buy this board.")).toBeVisible();
  await expect(page.getByTestId("cosmetic-fixture")).toHaveAttribute("data-fixture-debits", "0");
});
