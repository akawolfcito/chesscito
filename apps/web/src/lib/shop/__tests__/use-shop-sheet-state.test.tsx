import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const salesEnabled = vi.hoisted(() => vi.fn(() => true));
vi.mock("@/lib/pro/sales-policy", () => ({ isProSalesEnabled: salesEnabled }));
import { act, renderHook as renderHookRaw, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import enMessages from "@/lib/content/messages/en";

const IntlWrapper = ({ children }: { children: ReactNode }) => (
  <NextIntlClientProvider
    locale="en"
    messages={enMessages as Record<string, unknown>}
    onError={() => {}}
    getMessageFallback={({ key, namespace }) =>
      namespace ? `${namespace}.${key}` : key
    }
  >
    {children}
  </NextIntlClientProvider>
);
IntlWrapper.displayName = "IntlWrapper";

const renderHook = <T,>(callback: () => T) =>
  renderHookRaw(callback, { wrapper: IntlWrapper });

const TEST_WALLET = "0x000000000000000000000000000000000000abcd";
const SHOP_ADDRESS = "0x0000000000000000000000000000000000005099";
const TEST_CHAIN_ID = 42220;

// Mints the canonical SHOP_ITEMS shape consumed by useReadContracts.
// Order MUST match SHOP_ITEMS exactly:
//   PRO 6 ($1.99) → Founder 1 ($0.10) → CELO sibling 5.
function makeOnChainItems({
  celoConfigured = true,
  proConfigured = true,
} = {}) {
  return [
    {
      status: proConfigured ? "success" : "failure",
      result: proConfigured ? [1_990_000n, true] : null,
    }, // PRO $1.99
    { status: "success", result: [100_000n, true] }, // Founder $0.10
    {
      status: celoConfigured ? "success" : "failure",
      result: celoConfigured ? [1_000_000_000_000_000_000n, true] : null,
    },
  ];
}

// One stable token + plenty of CELO. Index 0 = USDC, last = CELO.
function makeBalances({ stableBalance = 1_000_000n, celoBalance = 10n ** 18n } = {}) {
  return [
    { status: "success", result: stableBalance }, // USDC
    { status: "success", result: stableBalance }, // USDT
    { status: "success", result: stableBalance }, // cUSD
    { status: "success", result: celoBalance }, // CELO
  ];
}

const useAccountMock = vi.hoisted(() =>
  vi.fn(() => ({ address: TEST_WALLET, isConnected: true })),
);
const useChainIdMock = vi.hoisted(() => vi.fn(() => TEST_CHAIN_ID));
// Read-contracts mock alternates between two return shapes — catalog
// (3 items) on even calls, balances (4 tokens) on odd calls. Each
// React render of the hook triggers this pair, so the alternator
// stays in lockstep across re-renders. `setReadContractsState` resets
// the counter + payloads.
let readContractsCallIndex = 0;
let catalogPayload: unknown = undefined;
let balancesPayload: unknown = undefined;
function setReadContractsState({
  catalog,
  balances,
}: {
  catalog?: unknown;
  balances?: unknown;
}) {
  readContractsCallIndex = 0;
  catalogPayload = catalog;
  balancesPayload = balances;
}
const useReadContractsMock = vi.hoisted(() =>
  vi.fn(() => {
    // Catalog first (even calls), balances second (odd) within each render.
    return readContractsCallIndex++ % 2 === 0
      ? { data: catalogPayload }
      : { data: balancesPayload };
  }),
);
const useReadContractMock = vi.hoisted(() => vi.fn(() => ({ data: 0n })));
const useWaitForReceiptMock = vi.hoisted(() =>
  vi.fn(() => ({ isLoading: false, isSuccess: false })),
);
const writeContractAsyncMock = vi.hoisted(() => vi.fn());
const useWriteContractMock = vi.hoisted(() =>
  vi.fn(() => ({
    writeContractAsync: writeContractAsyncMock,
    isPending: false,
  })),
);
const usePublicClientMock = vi.hoisted(() =>
  vi.fn(() => ({
    readContract: vi.fn().mockResolvedValue(0n),
  })),
);
const useSwitchChainMock = vi.hoisted(() => vi.fn(() => ({ switchChain: vi.fn() })));
const useConnectWalletMock = vi.hoisted(() =>
  vi.fn(() => ({ connectWallet: vi.fn(), isConnecting: false })),
);
const useMiniPayMock = vi.hoisted(() =>
  vi.fn(() => ({ hasProvider: false, isMiniPay: false, isReady: true })),
);
const trackMock = vi.hoisted(() => vi.fn());
const hapticSuccessMock = vi.hoisted(() => vi.fn());
const dispatchShieldChangeMock = vi.hoisted(() => vi.fn());
const waitForReceiptMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("wagmi", () => ({
  useAccount: () => useAccountMock(),
  useChainId: () => useChainIdMock(),
  useReadContracts: () => useReadContractsMock(),
  useReadContract: () => useReadContractMock(),
  useWaitForTransactionReceipt: () => useWaitForReceiptMock(),
  useWriteContract: () => useWriteContractMock(),
  usePublicClient: () => usePublicClientMock(),
  useSwitchChain: () => useSwitchChainMock(),
}));

vi.mock("@/lib/wallet/use-connect-wallet", () => ({
  useConnectWallet: () => useConnectWalletMock(),
}));

// Welcome Pack hook is wired into useShopSheetState; mock it here so
// this test stays focused on shop purchase orchestration. End-to-end
// coverage for the claim flow lives in use-welcome-pack-claim tests.
vi.mock("@/lib/shop/use-welcome-pack-claim", () => ({
  useWelcomePackClaim: () => ({
    state: "connect",
    claimedAt: null,
    onClaim: vi.fn(),
    onConnect: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-minipay", () => ({
  useMiniPay: () => useMiniPayMock(),
}));

vi.mock("@/lib/contracts/chains", () => ({
  getConfiguredChainId: () => TEST_CHAIN_ID,
  getMiniPayFeeCurrency: () => undefined,
  getShopAddress: () => SHOP_ADDRESS,
}));

vi.mock("@/lib/contracts/shop", () => ({ shopAbi: [] as const }));

vi.mock("@/lib/telemetry", () => ({
  track: (...args: unknown[]) => trackMock(...args),
}));

vi.mock("@/lib/haptics", () => ({
  hapticSuccess: () => hapticSuccessMock(),
}));

vi.mock("@/lib/shop/shield-events", () => ({
  dispatchShieldChange: () => dispatchShieldChangeMock(),
  subscribeToShieldChanges: () => () => {},
}));

vi.mock("@/lib/contracts/transaction-helpers", () => ({
  waitForReceiptWithTimeout: (...args: unknown[]) => waitForReceiptMock(...args),
}));

vi.mock("@/lib/errors", () => ({
  classifyTxError: () => "error",
  classifyTxErrorKind: () => "unknown",
  isTransactionTimeout: (err: unknown) =>
    err instanceof Error && err.message.includes("timeout"),
  isUserCancellation: (err: unknown) =>
    err instanceof Error && err.message.includes("User rejected"),
}));

import { useShopSheetState } from "../use-shop-sheet-state";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_FOUNDER_BADGE_ENABLED", "true");
  salesEnabled.mockReturnValue(true);
  vi.clearAllMocks();
  setReadContractsState({ catalog: undefined, balances: undefined });
  useAccountMock.mockReturnValue({ address: TEST_WALLET, isConnected: true });
  useChainIdMock.mockReturnValue(TEST_CHAIN_ID);
  useReadContractMock.mockReturnValue({ data: 0n });
  useWaitForReceiptMock.mockReturnValue({ isLoading: false, isSuccess: false });
  useWriteContractMock.mockReturnValue({
    writeContractAsync: writeContractAsyncMock,
    isPending: false,
  });
  usePublicClientMock.mockReturnValue({
    readContract: vi.fn().mockResolvedValue(0n),
  });
  useMiniPayMock.mockReturnValue({
    hasProvider: false,
    isMiniPay: false,
    isReady: true,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useShopSheetState — open/close", () => {
  it("starts closed and openSheet flips it open", () => {
    const { result } = renderHook(() => useShopSheetState());
    expect(result.current.open).toBe(false);
    expect(result.current.sheetProps.open).toBe(false);
    expect(result.current.sheetProps.showTrigger).toBe(false);

    act(() => result.current.openSheet());
    expect(result.current.open).toBe(true);
  });
});

describe("useShopSheetState — PRO purchase", () => {
  it("renders PRO (itemId 6n) in the sheet items so the user can tap it from the shop", () => {
    setReadContractsState({ catalog: makeOnChainItems(), balances: makeBalances() });
    const { result } = renderHook(() => useShopSheetState());
    const pro = result.current.sheetProps.items.find((i) => i.itemId === 6n);
    expect(pro).toBeDefined();
    expect(pro?.enabled).toBe(true);
    expect(pro?.onChainPrice).toBe(1_990_000n);
  });

});

describe("useShopSheetState — PRO redirects to the rail ProSheet, no approve+buyItem", () => {
  it("calls onSelectProItem and never opens the confirm sheet when PRO (itemId 6n) is tapped", () => {
    setReadContractsState({ catalog: makeOnChainItems(), balances: makeBalances() });
    const onSelectProItem = vi.fn();
    const { result } = renderHook(() => useShopSheetState({ onSelectProItem }));

    act(() => result.current.sheetProps.onSelectItem(6n));

    expect(onSelectProItem).toHaveBeenCalledTimes(1);
    expect(result.current.confirmProps.open).toBe(false);
    expect(result.current.confirmProps.selectedItem).toBeNull();
  });

  it("also closes the shop sheet itself so the caller's ProSheet can take over cleanly", () => {
    setReadContractsState({ catalog: makeOnChainItems(), balances: makeBalances() });
    const onSelectProItem = vi.fn();
    const { result } = renderHook(() => useShopSheetState({ onSelectProItem }));

    act(() => result.current.openSheet());
    expect(result.current.sheetProps.open).toBe(true);

    act(() => result.current.sheetProps.onSelectItem(6n));

    expect(result.current.sheetProps.open).toBe(false);
  });
});

it("omits the PRO catalog item even when the contract enables it", () => {
  salesEnabled.mockReturnValue(false);
  setReadContractsState({ catalog: makeOnChainItems(), balances: makeBalances() });
  const onSelectProItem = vi.fn();
  const { result } = renderHook(() => useShopSheetState({ onSelectProItem }));
  expect(result.current.sheetProps.items.find((item) => item.itemId === 6n)).toBeUndefined();
  act(() => result.current.sheetProps.onSelectItem(6n));
  expect(onSelectProItem).not.toHaveBeenCalled();
  expect(result.current.confirmProps.open).toBe(false);
  expect(writeContractAsyncMock).not.toHaveBeenCalled();
});

it("never lists the retired Founder Badge items (1n/5n), even when the contract enables them", () => {
  setReadContractsState({ catalog: makeOnChainItems(), balances: makeBalances() });
  const { result } = renderHook(() => useShopSheetState());
  const ids = result.current.sheetProps.items.map((item) => item.itemId);
  expect(ids).not.toContain(1n);
  expect(ids).not.toContain(5n);
});
