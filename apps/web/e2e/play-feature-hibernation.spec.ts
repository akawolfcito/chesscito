import { expect, test } from "@playwright/test";

const walletOne = "0x0000000000000000000000000000000000000001";
const walletTwo = "0x0000000000000000000000000000000000000002";
const pausedRoutes = ["/api/founder-status", "/api/inbox", "/api/pro/status", "/api/coach/credits"];
const measuredRoutes = [
  ...pausedRoutes,
  "/api/coach/history",
  "/api/my-victories",
];
const baseline = process.env.HIBERNATION_BASELINE === "1";
const mode = process.env.NEXT_PUBLIC_CHESSCITO_MODE;

test.skip(!mode, "Run with NEXT_PUBLIC_CHESSCITO_MODE matching the local server.");

test("mobile navigation measures feature requests with a simulated MiniPay wallet", async ({
  page, context, baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== "minipay" && testInfo.project.name !== "minipay-360");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const origin = new URL(baseURL!).origin;
  const requests: { step: string; path: string }[] = [];
  const fontHosts = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);
  let step = "guest Home";
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin === origin && url.pathname.startsWith("/api/")) {
      requests.push({ step, path: url.pathname });
    } else if (fontHosts.has(url.hostname)) {
      requests.push({ step, path: url.hostname });
    }
  });

  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    switch (url.pathname) {
      case "/api/founder-status":
        return route.fulfill({ json: { ownsFounder: true, since: 1 } });
      case "/api/inbox":
        return route.fulfill({ json: { messages: [], unreadCount: 0 } });
      case "/api/coach/credits":
        return route.fulfill({ json: { credits: 3 } });
      case "/api/pro/status": {
        const active = url.searchParams.get("wallet") === walletOne;
        return route.fulfill({ json: { active, expiresAt: active ? Date.now() + 7 * 86_400_000 : null } });
      }
      default:
        return route.fulfill({ json: url.pathname === "/api/peones/balance" ? { balance: 0 } : [] });
    }
  });

  await page.addInitScript(() => {
    type Listener = (payload: unknown) => void;
    const listeners = new Map<string, Set<Listener>>();
    let current = sessionStorage.getItem("phase1:wallet");
    const connect = (address: string | null) => {
      current = address;
      if (address) sessionStorage.setItem("phase1:wallet", address);
      else sessionStorage.removeItem("phase1:wallet");
      for (const listener of listeners.get("accountsChanged") ?? []) listener(address ? [address] : []);
    };
    Object.assign(window, {
      setPhase1Wallet: connect,
      ethereum: {
        get isMiniPay() { return current !== null; },
        on(event: string, listener: Listener) {
          const handlers = listeners.get(event) ?? new Set<Listener>();
          handlers.add(listener);
          listeners.set(event, handlers);
        },
        removeListener(event: string, listener: Listener) {
          listeners.get(event)?.delete(listener);
        },
        async request({ method }: { method: string }) {
          if (method === "eth_chainId") return "0xa4ec";
          if (method === "eth_accounts" || method === "eth_requestAccounts") {
            return current ? [current] : [];
          }
          throw new Error("Unsupported wallet method in test");
        },
      },
    });
    localStorage.setItem("chesscito:hub-tour:learn:v2", "1");
    localStorage.setItem("chesscito:hub-tour:daily:v1", "1");
  });

  const hubName = {
    play: "Chesscito Play Hub",
    learn: "Chesscito Learn home",
    full: "Chesscito Hub",
  }[mode as "play" | "learn" | "full"];
  const home = page.getByLabel(hubName, { exact: true });
  const walletButton = page.getByRole("button", { name: /connect wallet/i }).first();
  const injectedBranch = page.locator('[data-wallet-branch="injected"]');
  const settle = () => page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  async function setWallet(address: string | null, reload = false) {
    await page.evaluate((value) => {
      const mockWallet = window as Window & { setPhase1Wallet?: (address: string | null) => void };
      if (!mockWallet.setPhase1Wallet) throw new Error("MiniPay test wallet was not injected");
      mockWallet.setPhase1Wallet(value);
    }, address);
    if (reload) await page.reload();
    await expect(injectedBranch).toHaveCount(1);
    await expect(walletButton).toHaveCount(address ? 0 : 1);
    await settle();
  }

  await page.goto("/");
  await expect(home).toBeVisible();
  await expect(walletButton).toBeVisible();
  await settle();

  step = "wallet connection";
  await setWallet(walletOne, true);
  await expect(home).toBeVisible();

  if (mode === "play" || mode === "full") {
    step = "Arena";
    if (mode === "play") {
      await page.getByRole("button", { name: "Duel: pick your rival and play a full match" }).click();
    } else {
      await page.goto("/arena?fresh=1");
    }
    await expect(page.getByTestId("arena-difficulty-selector")).toBeVisible();
    await settle();

    step = "Account";
    await page.getByTestId("arena-account-chip").click();
    await expect(page.getByRole("button", { name: "Close account" })).toBeVisible();
    if (!baseline) {
      await expect(page.getByRole("button", { name: /manage pro|view pro|founder badge/i })).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Close account" }).click();

    step = "Shop";
    await page.locator('[data-dock-id="shop"]').getByRole("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await settle();
    await page.getByRole("dialog").getByRole("button", { name: /close/i }).click();

    step = "Leaderboard";
    await page.locator('[data-dock-id="leaderboard"]').getByRole("button").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await settle();
    await page.getByRole("dialog").getByRole("button", { name: /close/i }).click();

    step = "start match";
    await page.getByRole("button", { name: /^play$/i }).click();
    await expect(page.locator("button[data-square]")).toHaveCount(64);
    await settle();

    step = "abandon match";
    await page.getByRole("button", { name: "Resign", exact: true }).click();
    await page.getByTestId("arena-resign-confirm").click();
    await expect(page.getByText("You resigned", { exact: true }).first()).toBeVisible();
    await settle();

    step = "return to Hub";
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(home).toBeVisible();
    await settle();

    step = "checkmate result fixture";
    await page.goto("/dev/arena-end-state?variant=checkmate");
    await expect(page.getByTestId("dev-arena-end-state-root")).toBeVisible();
    await expect(page.getByRole("button", { name: "Close", exact: true })).toBeVisible();

    step = "on-demand Coach history";
    const history = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.origin === origin && url.pathname === "/api/coach/history";
    });
    await page.goto("/coach/history");
    await expect(page.getByRole("heading", { name: "JOURNAL", exact: true })).toBeVisible();
    await history;
    await page.goto("/");
    await expect(home).toBeVisible();
  }

  step = "return from background";
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await settle();

  step = "wallet change";
  const changedWallet = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.origin === origin && url.pathname === "/api/peones/balance" &&
      url.searchParams.get("wallet") === walletTwo;
  });
  await setWallet(walletTwo);
  await changedWallet;

  step = "wallet disconnection";
  await setWallet(null);
  step = "wallet reconnection and reload";
  await setWallet(walletOne, true);
  await expect(home).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  if (!baseline) {
    const loaded = await page.evaluate(async () => {
      const styles = [
        '400 16px "Fredoka"', '700 16px "Fredoka"', '300 16px "Rowdies"',
        '400 16px "Rowdies"', '700 16px "Rowdies"', '400 16px "Lilita One"',
      ];
      const faces = await Promise.all(styles.map((style) => document.fonts.load(style, "Chesscito Ágil")));
      return faces.map((matches) => matches.some((face) => face.status === "loaded"));
    });
    expect(loaded).toEqual([true, true, true, true, true, true]);
  }
  await page.screenshot({ animations: "disabled", path: testInfo.outputPath(`${mode}-home.png`) });

  const rows = [...measuredRoutes, ...fontHosts].map((path) => ({
    path,
    requests: requests.filter((request) => request.path === path).length,
  }));
  const apiTotal = requests.filter(({ path }) => path.startsWith("/api/")).length;
  await testInfo.attach("feature-requests", {
    body: JSON.stringify({ mode, rows, apiTotal, requests }, null, 2),
    contentType: "application/json",
  });
  console.log(JSON.stringify({ mode, rows, apiTotal }));
  if (!baseline) {
    await expect(home.getByRole("button", { name: /inbox|founder badge|manage pro|view pro|unlock pro/i })).toHaveCount(0);
    for (const path of [...pausedRoutes, ...fontHosts]) {
      expect(requests.filter((request) => request.path === path), path).toHaveLength(0);
    }
    if (mode === "play") {
      expect(requests.filter(({ path, step }) => path === "/api/my-victories" && /Home|Hub|wallet/.test(step))).toHaveLength(0);
    }
  }
});
