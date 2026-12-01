"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { BoardAssets } from "./types";

const BoardCosmeticContext = createContext<BoardAssets | null>(null);

/** The owner resolves selection once; rendering a move never makes requests. */
export function BoardCosmeticProvider({
  value,
  children,
}: {
  value: BoardAssets | null;
  children: ReactNode;
}) {
  return <BoardCosmeticContext.Provider value={value}>{children}</BoardCosmeticContext.Provider>;
}

/** Preview may override this subtree without mutating the equipped selection. */
export const BoardCosmeticOverride = BoardCosmeticProvider;

export function useBoardCosmetic(): BoardAssets | null {
  return useContext(BoardCosmeticContext);
}
