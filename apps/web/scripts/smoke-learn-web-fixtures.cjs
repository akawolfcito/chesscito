/* Run against a Web build with fixture-only Supabase and H5 settings.
 * Playwright intercepts every request, so no provider is contacted. */
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { chromium, expect } = require("@playwright/test");

const assets = path.resolve(process.argv[2]);
const origin = "http://localhost:4173";
const site = origin + "/training";
const backend = "https://zqzgtkdwhoammgcdoysl.supabase.co";
const owner = "e2caadd8-7c57-4518-a061-be1847d45431";
const mime = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png",
  ".avif": "image/avif", ".webp": "image/webp", ".woff2": "font/woff2", ".wasm": "application/wasm", ".svg": "image/svg+xml",
};

async function run() {
  let backup = null;
  let deleted = false;
  const errors = new Set();
  const backendRequests = [];
  const browsers = [];
  const args = process.env.CHESSCITO_CHROMIUM_SINGLE_PROCESS === "1" ? ["--single-process", "--disable-gpu", "--no-zygote"] : [];
  try {
    async function pageForBrowser({ accountId = owner, miniPay = false } = {}) {
      const browser = await chromium.launch({ args });
      browsers.push(browser);
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "en-US" });
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin === origin) {
          if (miniPay && url.pathname === "/") {
            return route.fulfill({ contentType: "text/html", body: "<main>Existing MiniPay Learn entry</main>" });
          }
          const extension = path.extname(url.pathname);
          const asset = extension ? url.pathname.replace(/^\/training(?=\/)/, "").slice(1) : "index.html";
          return route.fulfill({ contentType: mime[extension || ".html"], body: await readFile(path.join(assets, asset)) });
        }
        if (url.origin === backend) {
          backendRequests.push(route.request().method() + " " + url.pathname);
          const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
          const authResponse = (anonymous) => ({
            access_token: anonymous ? "fixture-anonymous" : "fixture-google:" + accountId,
            refresh_token: "fixture-refresh", expires_in: 3600, token_type: "bearer",
            user: { id: accountId, aud: "authenticated", is_anonymous: anonymous, user_metadata: {},
              app_metadata: { provider: "anonymous" }, identities: anonymous ? [] : [{ provider: "google" }] },
          });
          if (url.pathname === "/auth/v1/signup") return route.fulfill({ headers, json: authResponse(true) });
          if (url.pathname === "/auth/v1/user/identities/authorize") {
            assert.equal(route.request().headers().authorization, "Bearer fixture-anonymous");
            const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
            target.searchParams.set("redirect_uri", backend + "/auth/v1/callback");
            target.searchParams.set("fixture_return", url.searchParams.get("redirect_to"));
            return route.fulfill({ headers, json: { url: target.href } });
          }
          if (url.pathname === "/auth/v1/authorize") {
            const callback = new URL(url.searchParams.get("redirect_to"));
            callback.searchParams.set("code", "simulated-web-pkce-code");
            return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(callback.href)})</script>` });
          }
          if (url.pathname === "/auth/v1/token") {
            assert.ok(route.request().postDataJSON().code_verifier);
            return route.fulfill({ headers, json: authResponse(false) });
          }
          if (url.pathname.startsWith("/rest/v1/rpc/")) {
            const authorized = route.request().headers().authorization === "Bearer fixture-google:" + accountId;
            assert.equal(authorized, true);
            const ownBackup = accountId === owner ? backup : null;
            if (url.pathname.endsWith("/read_android_backup")) return route.fulfill({ headers, json: ownBackup });
            if (url.pathname.endsWith("/sync_android_backup")) {
              const args = route.request().postDataJSON();
              if (accountId !== owner) return route.fulfill({ headers, status: 204 });
              if (backup) assert.equal(args.p_player, backup.player_id);
              assert.deepEqual(Object.keys(args).sort(), [
                "p_exercises", "p_first_great_session", "p_focus_days", "p_legacy_focus",
                "p_nickname", "p_nickname_changed", "p_player",
              ]);
              backup = { player_id: args.p_player, nickname: args.p_nickname, exercises: args.p_exercises,
                focus_days: args.p_focus_days, first_great_session: args.p_first_great_session, legacy_focus: args.p_legacy_focus };
              return route.fulfill({ headers, status: 204 });
            }
            if (url.pathname.endsWith("/delete_android_account")) {
              assert.equal(accountId, owner);
              deleted = true;
              backup = null;
              return route.fulfill({ headers, status: 204 });
            }
          }
          if (url.pathname === "/auth/v1/logout") return route.fulfill({ status: 204, headers });
        }
        if (url.hostname === "accounts.google.com" && url.pathname === "/o/oauth2/v2/auth") {
          const callback = new URL(url.searchParams.get("fixture_return"));
          callback.searchParams.set("code", "simulated-web-pkce-code");
          return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(callback.href)})</script>` });
        }
        if (url.hostname === "pagead2.googlesyndication.com" && url.pathname.endsWith("/adsbygoogle.js")) {
          return route.fulfill({
            contentType: "text/javascript",
            body: `(() => {
              if (document.currentScript.dataset.adbreakTest !== "on") throw Error("expected Google test mode");
              const queue = window.adsbygoogle;
              const accept = (params) => {
                if (params.onReady) { params.onReady(); return; }
                window.rewardPlacements = [...(window.rewardPlacements || []), params.name];
                params.beforeReward(() => { params.adViewed(); params.adViewed(); });
                params.adBreakDone();
              };
              queue.push = accept;
              queue.forEach(accept);
            })();`,
          });
        }
        errors.add(url.origin + url.pathname);
        return route.abort();
      });
      const page = await context.newPage();
      if (miniPay) await page.addInitScript(() => { window.ethereum = { isMiniPay: true }; });
      page.setDefaultTimeout(12_000);
      page.on("pageerror", () => errors.add("browser JavaScript exception"));
      return page;
    }

    async function profile(page) {
      await page.getByTestId("android-profile-trigger").click();
      const dialog = page.getByRole("dialog", { name: "Profile" });
      await dialog.waitFor();
      return dialog;
    }

    const page = await pageForBrowser();
    await page.goto(site);
    await page.getByTestId("learn-exercises-cta").click();
    await page.getByRole("button", { name: /let.s go/i }).click();
    const hint = page.getByRole("button", { name: "Hint", exact: true });
    await hint.click();
    await page.getByRole("button", { name: "Watch ad" }).click();
    await expect(hint).toHaveAccessibleDescription(/origin$/);
    for (const description of ["destination", "move", "origin"]) {
      await hint.click();
      await expect(hint).toHaveAccessibleDescription(new RegExp(description + "$"));
    }
    assert.deepEqual(await page.evaluate(() => window.rewardPlacements), ["hint-pack"]);
    await page.locator(".playhub-board-piece-float").first().click();
    await page.locator('[data-square="h4"]').click();
    await page.getByText("+3 STARS").waitFor();
    await page.reload();
    await page.getByText("1/8", { exact: true }).waitFor();
    console.log("Chromium verified one simulated H5 placement, the full progressive hint cycle and guest completion.");
    await page.getByTestId("piece-chip-trigger").click();
    await page.locator('[data-bonus="locked"]').first().click();
    const bonus = page.getByRole("dialog", { name: "BONUS" });
    await bonus.getByRole("button", { name: "Watch ad" }).click();
    await bonus.waitFor({ state: "hidden" });
    await expect.poll(() => page.evaluate(() => window.rewardPlacements)).toEqual(["bonus-exercise"]);
    await page.reload();
    await page.getByTestId("piece-chip-trigger").click();
    await page.locator('[data-bonus="unlocked"]').first().waitFor();
    console.log("BONUS unlock persisted after reloading the Web build.");

    await page.goto(site);
    let dialog = await profile(page);
    await dialog.getByRole("button", { name: "Save guest progress with Google" }).click();
    await expect(page.getByTestId("android-profile-trigger")).toBeVisible();
    try {
      await expect.poll(() => backup?.exercises.some(({ stars }) => stars === 3) ?? false, { timeout: 12_000 }).toBe(true);
    } catch (error) {
      throw new Error("Simulated sign-in did not save progress. Requests: " + backendRequests.join(", ") + ". " + error.message);
    }
    await page.getByTestId("android-profile-panel").waitFor({ state: "hidden" });
    dialog = await profile(page);
    await dialog.getByText("Google account linked").waitFor();
    await dialog.getByRole("button", { name: "Sign out" }).click();
    await page.getByTestId("android-profile-panel").waitFor({ state: "hidden" });
    await page.goto(site + "/exercises?piece=rook");
    await page.getByText("1/8", { exact: true }).waitFor();

    console.log("The signed-out browser kept guest progress.");
    const second = await pageForBrowser();
    await second.goto(site);
    dialog = await profile(second);
    await dialog.getByRole("button", { name: "Restore with Google" }).click();
    await second.getByTestId("android-profile-panel").waitFor({ state: "hidden" });
    dialog = await profile(second);
    await dialog.getByText("Google account linked").waitFor();
    await second.goto(site + "/exercises?piece=rook");
    await second.getByText("1/8", { exact: true }).waitFor();
    console.log("Chromium verified PKCE request, guest association, sign-out and restore across isolated browser contexts using simulated Supabase.");

    await second.getByRole("button", { name: /let.s go/i }).click();
    await second.getByTestId("piece-chip-trigger").click();
    await second.locator('[data-bonus="locked"]').first().waitFor();
    const canonical = backup.player_id;
    const localUuid = await second.evaluate((accountId) => new Promise((resolve, reject) => {
      const open = indexedDB.open("chesscito-learn-web:" + accountId);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const read = db.transaction("progress").objectStore("progress").get("chesscito:android:profile-backup");
        read.onsuccess = () => { db.close(); resolve(JSON.parse(read.result.value).id); };
        read.onerror = () => { db.close(); reject(read.error); };
      };
    }), owner);
    assert.equal(localUuid, canonical);
    console.log("Web restored the canonical player ID, while BONUS stayed on its original browser.");
    const isolated = await pageForBrowser({ accountId: "0546e4e2-e4ed-4737-968f-53d6b0e1f461" });
    await isolated.goto(site);
    dialog = await profile(isolated);
    await dialog.getByRole("button", { name: "Restore with Google" }).click();
    await isolated.getByTestId("android-profile-panel").waitFor({ state: "hidden" });
    await isolated.goto(site + "/exercises?piece=rook");
    await isolated.getByText("0/8", { exact: true }).waitFor();
    await isolated.context().close();

    await second.goto(site);
    dialog = await profile(second);
    await dialog.getByRole("button", { name: /delete remote account and backup/i }).click();
    await dialog.getByRole("button", { name: /delete remote account and backup/i }).click();
    await expect.poll(() => deleted).toBe(true);
    assert.equal(backup, null);
    console.log("The deletion action removed the simulated account and backup.");

    const journey = await pageForBrowser();
    await journey.goto(site);
    await journey.getByTestId("learn-exercises-cta").click();
    await journey.getByRole("button", { name: /let.s go/i }).click();
    async function move(square) {
      await journey.locator(".playhub-board-piece-float").first().click();
      await journey.locator(`[data-square="${square}"]`).click();
      await journey.waitForFunction((target) => {
        const piece = document.querySelector(".playhub-board-piece-float")?.getBoundingClientRect();
        const cell = document.querySelector(`[data-square="${target}"]`)?.getBoundingClientRect();
        return piece && cell && Math.abs(piece.x + piece.width / 2 - cell.x - cell.width / 2) < 10 &&
          Math.abs(piece.y + piece.height / 2 - cell.y - cell.height / 2) < 10;
      }, square);
    }
    const continueExercise = async () => journey.getByText("Tap to Continue", { exact: true }).click();
    await move("h4");
    await continueExercise();
    for (const square of ["e8", "b8", "b4"]) await move(square);
    await continueExercise();
    for (const square of ["b7", "b3", "g3", "g7"]) await move(square);
    await continueExercise();
    const maze = journey.getByRole("dialog", { name: "First Maze Unlocked" });
    await maze.getByRole("button", { name: "Enter Maze" }).click();
    await journey.getByRole("dialog", { name: "Great Focus Session" })
      .getByRole("button", { name: "Continue", exact: true }).click();
    for (const square of ["d6", "d8", "b8", "b7", "a7", "a5", "b5", "b2", "e2", "e1"]) await move(square);
    await journey.getByText(/first completion/i).first().waitFor();
    await journey.getByRole("button", { name: "Continue", exact: true }).filter({ hasText: "Continue" }).click();
    console.log("The Web Rook pilot progressed from the first exercise to the completed first labyrinth.");

    const miniPay = await pageForBrowser({ miniPay: true });
    await miniPay.goto(site);
    await miniPay.getByText("Existing MiniPay Learn entry").waitFor();
    assert.deepEqual([...errors], []);
    console.log("Another browser account started empty; simulated MiniPay returned to the existing Learn entry.");
  } finally {
    await Promise.all(browsers.map((browser) => browser.close()));
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
