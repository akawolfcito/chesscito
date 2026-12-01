/** Rollout visibility and commercial authorization are deliberately separate. */
export function isCosmeticShopEnabled(): boolean {
  return process.env.NEXT_PUBLIC_COSMETIC_SHOP_ENABLED === "true";
}

export function isLocalCosmeticPreview(): boolean {
  return process.env.NODE_ENV === "development" &&
    !process.env.NEXT_PUBLIC_VERCEL_ENV &&
    process.env.NEXT_PUBLIC_COSMETIC_LOCAL_PREVIEW === "true";
}

export function isCosmeticSalesEnabled(): boolean {
  return isCosmeticShopEnabled() && !isLocalCosmeticPreview() && process.env.COSMETIC_SALES_ENABLED === "true";
}
