import { expect, test } from "@playwright/test";

const walletOne = "0x0000000000000000000000000000000000000001";
const walletTwo = "0x0000000000000000000000000000000000000002";
const pausedRoutes = ["/api/founder-status", "/api/inbox", "/api/coach/credits"];
const measuredRoutes = [
  ...pausedRoutes,
  "/api/pro/status",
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
  let step = "guest Home";
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin === origin && measuredRoutes.includes(url.pathname)) {
      requests.push({ step, path: url.pathname });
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
    const connect = (address: string) => {
      current = address;
      sessionStorage.setItem("phase1:wallet", address);
      for (const listener of listeners.get("accountsChanged") ?? []) listener([address]);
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
  const settle = () => page.waitForLoadState("networkidle");
  async function setWallet(address: string, reload = false) {
    const status = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === "/api/pro/status" && url.searchParams.get("wallet") === address;
    });
    await page.evaluate((value) => {
      const mockWallet = window as Window & { setPhase1Wallet?: (address: string) => void };
      if (!mockWallet.setPhase1Wallet) throw new Error("MiniPay test wallet was not injected");
      mockWallet.setPhase1Wallet(value);
    }, address);
    if (reload) await page.reload();
    expect((await status).ok()).toBe(true);
    await settle();
  }

  await page.goto("/");
  await expect(home).toBeVisible();
  await settle();

  step = "wallet connection";
  await setWallet(walletOne, true);
  await expect(home).toBeVisible();

  if (mode === "play") {
    step = "Arena";
    await page.getByRole("button", { name: "Duel: pick your rival and play a full match" }).click();
    await expect(page.getByTestId("arena-difficulty-selector")).toBeVisible();
    await settle();

    step = "PRO entitlement";
    const account = page.getByTestId("arena-account-chip");
    await expect(account).toContainText(/PRO ·/);
    await account.click();
    await page.getByRole("button", { name: /Manage PRO/ }).click();
    await expect(page.getByTestId("pro-active-banner")).toBeVisible();
    await page.getByTestId("pro-close").click();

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

    step = "finish match";
    await page.getByRole("button", { name: "Resign", exact: true }).click();
    await page.getByTestId("arena-resign-confirm").click();
    await expect(page.getByText("You resigned", { exact: true }).first()).toBeVisible();
    await settle();

    step = "return to Hub";
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(home).toBeVisible();
    await settle();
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
  await setWallet(walletTwo);

  const rows = measuredRoutes.map((path) => ({
    path,
    requests: requests.filter((request) => request.path === path).length,
  }));
  await testInfo.attach("feature-requests", {
    body: JSON.stringify({ mode, rows, requests }, null, 2),
    contentType: "application/json",
  });
  console.log(JSON.stringify({ mode, rows }));
  if (!baseline) {
    for (const path of pausedRoutes) {
      if (mode === "full" && path === "/api/founder-status") continue;
      expect(requests.filter((request) => request.path === path), path).toHaveLength(0);
    }
    if (mode === "play") {
      expect(requests.filter((request) => request.path === "/api/my-victories")).toHaveLength(0);
    }
  }
});
