/* Requires the local Android Vite build and Playwright Chromium. The Android
 * WebView asset server is modeled through interception without a port or server. */
const assert = require("node:assert/strict");
const { mkdir, readFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("@playwright/test");

const bundle = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, "../android-dist");
const webLearn = process.env.CHESSCITO_WEB_SMOKE === "1";
const origin = "http://localhost:4173";
const surface = origin + (webLearn ? "/training" : "");
const mimeByExtension = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
};

async function capture(page, label) {
  const directory = process.env.CHESSCITO_ANDROID_SMOKE_CAPTURES;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: path.join(directory, label + ".png"), animations: "disabled" });
}

async function checkRewardedHint(page) {
  const hint = page.getByRole("button", { name: "Hint", exact: true });
  const board = page.locator(".playhub-board-canvas");
  await hint.click();
  const modal = page.getByRole("dialog", { name: "Hint" });
  await modal.getByText(/unlocks? three hints/i).waitFor();
  await capture(page, "chromium-rewarded-hint");
  await modal.getByRole("button", { name: "Cancel" }).click();
  await modal.waitFor({ state: "hidden" });
  await hint.click();
  await modal.getByRole("button", { name: "Watch ad" }).click();
  await page.getByRole("status").filter({ hasText: /no ad is available/i }).waitFor();
  assert.equal(await board.locator(".is-peones-hint").count(), 0);
  console.log("Offline and cancelled ads do not grant a hint. Exercise remains available.");
}

async function run() {
  const args = process.env.CHESSCITO_CHROMIUM_SINGLE_PROCESS === "1"
    ? ["--single-process", "--disable-gpu", "--no-zygote"]
    : [];
  const browser = await chromium.launch({ args });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const unexpectedRequests = new Set();
    const pageErrors = new Set();
    page.on("pageerror", (error) => pageErrors.add(error.message));
    await page.exposeFunction("recordBlockedAndroidConnection", (address) => {
      unexpectedRequests.add("CSP blocked " + address);
    });
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => {
        if (event.effectiveDirective !== "connect-src") return;
        const blocked = new URL(event.blockedURI, location.origin);
        void window.recordBlockedAndroidConnection(blocked.origin + blocked.pathname);
      });
    });
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || url.pathname.startsWith("/api/")) {
        unexpectedRequests.add(url.origin + url.pathname);
        await route.abort();
        return;
      }
      const extension = path.extname(url.pathname);
      const localPath = extension ? url.pathname.replace(/^\/training(?=\/)/, "").slice(1) : "index.html";
      try {
        const body = await readFile(path.join(bundle, localPath));
        await route.fulfill({
          status: 200,
          contentType: mimeByExtension[extension || ".html"] ?? "application/octet-stream",
          body,
        });
      } catch {
        unexpectedRequests.add("Missing packaged asset " + url.pathname);
        await route.fulfill({ status: 404, body: "Missing packaged asset" });
      }
    });

    const routes = [
      ["/", /FOCUS PASSPORT/i],
      ["/exercises?piece=rook", /Move to h4/],
      ["/challenge/daily", /Daily Tactic/],
      ["/minigames", /Mini-games/],
      ["/es/exercises?piece=rook", /Mover a h4/],
    ];
    for (const [route, expected] of routes) {
      await page.goto(surface + route);
      await page.locator("main").first().getByText(expected).first().waitFor();
      console.log("Loaded", route);
    }

    await page.goto(surface);
    await context.setOffline(true);
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    await page.getByTestId("learn-exercises-cta").click();
    await page.waitForURL("**/exercises**");
    const mission = page.getByRole("dialog");
    await mission.getByRole("button", { name: /let.s go/i }).click();
    await mission.waitFor({ state: "hidden" });
    await checkRewardedHint(page);
    const source = page.locator('[data-square="b4"]');
    const target = page.locator('[data-square="h4"]');
    const rook = page.locator(".playhub-board-piece-float").first();
    const sourceBox = await source.boundingBox();
    const pieceBox = await rook.boundingBox();
    assert.ok(sourceBox && pieceBox);
    const centerDelta = (coord, size) => Math.abs(
      sourceBox[coord] + sourceBox[size] / 2 - pieceBox[coord] - pieceBox[size] / 2,
    );
    assert.ok(centerDelta("x", "width") < sourceBox.width / 4);
    assert.ok(centerDelta("y", "height") < sourceBox.height / 4);
    await rook.click();
    await page.locator(".playhub-board-dot").first().waitFor();
    await target.click();
    await page.getByText("+3 STARS").waitFor();

    await page.waitForFunction(async () => {
      const databases = await window.indexedDB.databases();
      return databases.some(({ name }) => name?.startsWith("chesscito"));
    });
    await page.reload();
    await page.getByText("1/8", { exact: true }).waitFor();
    assert.equal(await page.getByText("3", { exact: true }).first().isVisible(), true);
    console.log("Completed the first Rook exercise offline and verified 3 stars after reload.");

    const dock = page.locator(".chesscito-dock");
    assert.deepEqual(await dock.locator("[data-dock-id]").evaluateAll((items) =>
      items.map((item) => item.getAttribute("data-dock-id"))), ["arena", "badge", "trophies"]);
    await dock.locator('[data-dock-id="badge"]').getByRole("button").click();
    const badges = page.getByRole("dialog", { name: "Your Badges" });
    await badges.getByText("Rook Ascendant").waitFor();
    assert.equal(await badges.getByRole("button", { name: "Claim Badge" }).count(), 0);
    await capture(page, "chromium-badges");
    await badges.getByRole("button", { name: "Close badges" }).click();
    await dock.locator('[data-dock-id="trophies"]').getByRole("button").click();
    const trophies = page.getByRole("dialog").filter({ hasText: "First Focus Day" });
    await trophies.waitFor();
    await capture(page, "chromium-trophies");
    await trophies.getByRole("button", { name: "Close trophies" }).click();
    console.log("Pieces, Badges and Trophies are reachable offline in the Android dock.");

    // Simulate a new query on the current exercise route without a DOM reload.
    await page.evaluate(() => {
      window.history.pushState(null, "", (location.pathname.startsWith("/training") ? "/training" : "") + "/exercises?piece=bishop");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await page.getByText("Bishop", { exact: true }).first().waitFor();
    console.log("Same-route query changed the active piece to Bishop.");
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(surface);
    const profile = page.getByTestId("android-profile-trigger");
    await profile.waitFor();
    const headerWidth = await page.locator(".hub-lite-hud").evaluate((header) => ({
      width: header.clientWidth,
      used: header.scrollWidth,
    }));
    assert.ok(headerWidth.used <= headerWidth.width + 1);
    const appliedInsets = await page.evaluate(() => {
      const vars = document.documentElement.style;
      vars.setProperty("--chesscito-android-safe-top", "27px");
      vars.setProperty("--chesscito-android-safe-left", "24px");
      const scaffold = getComputedStyle(document.querySelector(".hub-lite-scaffold"));
      const header = getComputedStyle(document.querySelector(".hub-lite-hud"));
      return { top: parseFloat(scaffold.paddingTop), left: parseFloat(header.paddingLeft) };
    });
    assert.ok(appliedInsets.top >= 27 && appliedInsets.left >= 10);
    const readId = () => page.evaluate((dbName) => new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const row = db.transaction("progress").objectStore("progress").get("chesscito:android:profile-backup");
        row.onerror = () => { db.close(); reject(row.error); };
        row.onsuccess = () => { db.close(); resolve(JSON.parse(row.result.value).id); };
      };
    }), webLearn ? "chesscito-learn-web" : "chesscito-learn");
    const savedId = await readId();
    await profile.click();
    const profileSheet = page.getByRole("dialog", { name: "Profile" });
    assert.equal(await profileSheet.getAttribute("data-testid"), "android-profile-panel");
    const frame = await profileSheet.evaluate((panel) => getComputedStyle(panel.firstElementChild).backgroundImage);
    assert.ok(frame.includes("panel-mision-icon"));
    await profileSheet.getByLabel("Nickname").fill("admin");
    await profileSheet.getByRole("button", { name: "Save" }).click();
    await profileSheet.getByRole("alert").getByText("Choose another nickname.").waitFor();
    assert.equal(await profileSheet.getByRole("button", { name: "Link Google account" }).count(), 0);
    await profileSheet.getByLabel("Nickname").fill("Practice Rook");
    await profileSheet.getByRole("button", { name: "Save" }).click();
    await profileSheet.waitFor({ state: "hidden" });
    await page.reload();
    await profile.getByText("Practice Rook", { exact: true }).waitFor();
    await capture(page, "chromium-identity-hub");
    const reloadedId = await readId();
    assert.equal(savedId === reloadedId, true);
    console.log("Local profile retains the same UUID and validated nickname at 360px.");

    await page.addInitScript(() => {
      Object.defineProperty(navigator, "languages", { configurable: true, get: () => ["es-CO", "en-US"] });
    });
    await page.goto(surface);
    await page.waitForURL("**/es");
    const languageChip = page.getByTestId("language-chip");
    await languageChip.getByText("ES", { exact: true }).waitFor();
    await languageChip.click();
    await page.getByTestId("language-tile-en").click();
    await page.getByTestId("language-chip-confirm").click();
    await languageChip.getByText("EN", { exact: true }).waitFor();
    await page.reload();
    await languageChip.getByText("EN", { exact: true }).waitFor();
    await profile.getByText("Practice Rook", { exact: true }).waitFor();
    console.log("First launch detects Spanish (Colombia); explicit English wins across subsequent launches.");

    if (webLearn) {
      await context.setOffline(false);
      for (const width of [320, 360, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        for (const prefix of ["", "/es"]) {
          await page.goto(surface + (prefix || "/"));
          await page.getByTestId("learn-exercises-cta").waitFor();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
          await page.goto(surface + prefix + "/exercises?piece=rook");
          const board = page.locator(".playhub-board-canvas");
          await board.waitFor();
          const box = await board.boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= width + 1);
        }
      }
      console.log("Learn Web HUB and Stage fit at 320, 360, 390 and 1280px in EN and ES.");
    }
    assert.deepEqual([...unexpectedRequests], []);
    assert.deepEqual([...pageErrors], []);
    console.log("No external or API requests, missing assets, or JavaScript errors.");
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
