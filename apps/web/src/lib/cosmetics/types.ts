/** Cosmetic pilot contracts. The only currently supported category is board. */
export type CosmeticProduct = {
  id: string;
  name: string;
  category: "board";
  pricePeones: number;
  version: number;
  assetKey: string;
  assetsReady: boolean;
};

/** Basenames without extension; each asset has PNG/WebP/AVIF siblings. */
export type BoardAssets = {
  frame: string;
  light: string;
  dark: string;
};

export type CosmeticState = {
  products: CosmeticProduct[];
  ownedProductIds: string[];
  equippedProductId: string | null;
};
