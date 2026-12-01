import { afterEach, expect, it, vi } from "vitest";
import { isCosmeticSalesEnabled, isLocalCosmeticPreview } from "../flags";
afterEach(() => vi.unstubAllEnvs());
it("cannot charge Peones while temporary local artwork is selected", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "");
  vi.stubEnv("NEXT_PUBLIC_COSMETIC_SHOP_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_COSMETIC_LOCAL_PREVIEW", "true");
  vi.stubEnv("COSMETIC_SALES_ENABLED", "true");
  expect(isLocalCosmeticPreview()).toBe(true);
  expect(isCosmeticSalesEnabled()).toBe(false);
});
